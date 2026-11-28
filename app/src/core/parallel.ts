import { audioFilter, buildCommand, CMD_HEAD, COLOR_TAGS, finishArgs, musicSequence, partPathFor, resolveSegments } from "./buildCommand";
import { unitStats } from "./color";
import type { ClipRef, OutputSettings, Project, Segment } from "./project";
import { nsT } from "../i18n";

const t = nsT("engine");

/**
 * 동시 인코딩: 타임라인을 프레임 경계에서 n개로 나눠 각각 영상만 인코딩하고(하드웨어 인코더 여러 개를 동시에 사용),
 * 재인코딩 없이 이어 붙이면서 음악을 넣는다. 같은 설정이면 나눠 인코딩한 프레임이 한 번에 한 것과 비트 단위로 같다
 * (M4 Max 4K 측정: 이음새 PSNR 무한대, VMAF 동일).
 *
 * 조각들은 ffmpeg **하나**에서 출력 여러 개로 인코딩한다. ffmpeg를 조각마다 따로 띄우면, 이미 인코딩 중인 프로세스가 있을 때
 * 새 프로세스의 하드웨어 인코더가 mp4용 헤더를 만드는 시험 인코딩(global header)을 하면서 둘 다 느린 상태(합계 약 1.5배)에
 * 빠지는 경우가 절반쯤 있었다 (문서 11절). 한 프로세스로 묶으면 매번 빠른 쪽(약 3.1배)이 나온다.
 */

const f = (n: number) => String(Math.round(n * 1000) / 1000);

/** 하드웨어 인코더일 때만 나눌 수 있다 (소프트웨어 2-pass는 나누면 결과가 달라짐) */
export const canSplit = (o: OutputSettings) => (o.codec === "hevc_videotoolbox" || o.codec === "h264_videotoolbox") && !o.multiPass;

/** 출력 프레임레이트 (정확한 분수 식이 있으면 그것으로) */
export function fpsOf(o: OutputSettings): number {
  const m = o.fpsExpr?.match(/^(\d+)\/(\d+)$/);
  return m ? Number(m[1]) / Number(m[2]) : o.fps;
}

/** 클립별 색 통계를 전체 기준으로 고정 (컴파운드가 나뉘어도 구성원 모두 같은 보정 값이 되도록) */
function frozenClips(p: Project): ClipRef[] {
  const statsOf = unitStats(p.clips, (c) => c.colorStats);
  return p.clips.map((c) => {
    const { compound: _drop, ...rest } = c;
    const st = statsOf(c);
    return st ? { ...rest, colorStats: st } : rest;
  });
}

/** (클립 번호, 구간) 목록 → 프로젝트의 클립 목록 (같은 클립이 이어지면 한 항목으로) */
function toClips(frozen: ClipRef[], list: { clipIndex: number; seg: Segment }[]): ClipRef[] {
  const out: ClipRef[] = [];
  let last = -1;
  for (const { clipIndex, seg } of list) {
    if (clipIndex === last) out[out.length - 1].segments.push(seg);
    else out.push({ ...frozen[clipIndex], segments: [seg] });
    last = clipIndex;
  }
  return out;
}

/** 타임라인 [a, b) 구간만 담은 영상 전용 프로젝트 (자르는 자리는 그 구간 안 프레임 경계로 맞춘다) */
export function sliceProject(p: Project, a: number, b: number): Project {
  const fps = fpsOf(p.output);
  const frozen = frozenClips(p);
  const list: { clipIndex: number; seg: Segment }[] = [];
  let off = 0;
  for (const { clipIndex, seg } of resolveSegments(p.clips)) {
    const len = seg.end - seg.start;
    const lo = Math.max(a, off);
    const hi = Math.min(b, off + len);
    if (hi - lo > 1e-6) {
      // 구간 시작에서 프레임 단위로 맞춘 위치 (한 번에 인코딩할 때 fps 필터가 만드는 프레임과 같은 자리)
      const snap = (x: number) => Math.round((x - off) * fps) / fps;
      const s = lo <= off + 1e-6 ? 0 : snap(lo);
      const e = hi >= off + len - 1e-6 ? len : snap(hi);
      if (e - s > 0.5 / fps) list.push({ clipIndex, seg: { start: seg.start + s, end: seg.start + e } });
    }
    off += len;
  }
  // 조각은 영상만 (소리는 이어 붙이는 단계에서 전체를 한 번에 만든다)
  return { clips: toClips(frozen, list), music: [], output: { ...p.output, parallel: undefined, originalAudio: "drop" } };
}

/** 타임라인을 n개로 나눌 자리 (프레임 경계, 각 조각 길이) */
export function splitPoints(p: Project, n: number): number[] {
  const fps = fpsOf(p.output);
  const total = resolveSegments(p.clips).reduce((x, s) => x + s.seg.end - s.seg.start, 0);
  const pts = [0];
  for (let k = 1; k < n; k++) pts.push(Math.round(((total * k) / n) * fps) / fps);
  pts.push(total);
  return pts;
}

export interface ParallelPlan {
  stage: { runs: string[][]; durations: number[]; temps: string[]; listFile: string; list: string };
  /** 이어 붙이기 + 음악 + 최종 출력(.part) */
  mux: string[];
  partPath: string;
  outputPath: string;
  totalDuration: number;
}

/** concat 목록의 파일 경로 따옴표 처리 */
const listLine = (path: string) => `file '${path.replace(/'/g, "'\\''")}'`;

/**
 * 영상만 있는 명령 여러 개를 ffmpeg 하나로 합친다: 입력을 차례로 잇고, 필터 그래프를 합치고, 출력을 차례로 둔다.
 * make(k, 입력 번호 시작, 라벨 접두사)가 k번째 명령을 만든다 (buildCommand의 inputOffset·labelPrefix로 이름이 겹치지 않게).
 */
export function combineCommands(n: number, make: (k: number, inputOffset: number, labelPrefix: string) => string[]): string[] {
  const ins: string[] = [];
  const graphs: string[] = [];
  const outs: string[] = [];
  let off = 0;
  for (let k = 0; k < n; k++) {
    const a = make(k, off, n > 1 ? `p${k}` : "");
    if (CMD_HEAD.some((x, i) => a[i] !== x)) throw new Error(t("build.cannotMerge"));
    const fi = a.indexOf("-filter_complex");
    const own = a.slice(CMD_HEAD.length, fi);
    ins.push(...own);
    graphs.push(a[fi + 1]);
    outs.push(...a.slice(fi + 2));
    off += own.filter((x) => x === "-i").length;
  }
  return [...CMD_HEAD, ...ins, "-filter_complex", graphs.join(";"), ...outs];
}

export function buildParallel(p: Project, n: number, tmpDir: string, id: string): ParallelPlan {
  const full = buildCommand(p); // 전체 검증 + 길이
  const total = full.totalDuration;
  const pts = splitPoints(p, n);
  const fps = fpsOf(p.output);
  const temps: string[] = [];
  const durations: number[] = [];
  const run = combineCommands(n, (k, inputOffset, labelPrefix) => {
    const part = sliceProject(p, pts[k], pts[k + 1]);
    part.output = { ...part.output, path: `${tmpDir}/par-${id}-${k}.mp4` };
    const b = buildCommand(part, { inputOffset, labelPrefix });
    temps.push(b.partPath);
    durations.push(b.totalDuration);
    // 임시 조각은 바로 이어 붙이므로 색인 위치를 신경 쓸 필요가 없다 (자리를 미리 잡지 않음)
    const i = b.args.indexOf("-moov_size");
    const args = i >= 0 ? [...b.args.slice(0, i), ...b.args.slice(i + 2)] : b.args;
    // 마지막이 아닌 조각은 정확히 그 프레임 수만큼만: 끝에서 fps 필터가 마지막 프레임을 한 장 더 채우면
    // 이음새에 같은 프레임이 두 번 나오고 뒤 조각 전체가 한 프레임 늦어진다 (59.94fps 원본에서 확인, 문서 11절)
    if (k < n - 1) {
      const m = args.indexOf("-map");
      args.splice(m + 2, 0, "-frames:v", String(Math.round((pts[k + 1] - pts[k]) * fps)));
    }
    return args;
  });
  // 실행은 하나. 진행 정보(out_time)는 가장 많이 나아간 출력을 따르므로 가장 긴 조각의 길이를 기준으로 한다
  const runs = [run];
  const runDurations = [Math.max(...durations)];
  const o = p.output;
  const listFile = `${tmpDir}/par-${id}.txt`;
  const music = musicSequence(p, total).seq;
  const mux = ["-hide_banner", "-y", "-progress", "pipe:1", "-nostats", "-f", "concat", "-safe", "0", "-i", listFile];
  // 원본 소리를 유지하면 구간마다 원본에서 소리만 다시 읽는다 (영상은 이미 인코딩된 조각을 그대로 쓴다)
  const segs = resolveSegments(p.clips);
  const keep = o.originalAudio === "keep";
  if (keep) segs.forEach(({ clipIndex, seg }) => mux.push("-vn", "-ss", f(seg.start), "-t", f(seg.end - seg.start), "-i", p.clips[clipIndex].path));
  const musicFirst = 1 + (keep ? segs.length : 0);
  music.forEach((m) => mux.push("-i", m.path));
  const af = audioFilter(p, segs, (k) => 1 + k, musicFirst, total);
  if (af) mux.push("-filter_complex", af, "-map", "0:v", "-map", "[aout]");
  else mux.push("-map", "0:v");
  mux.push("-c:v", "copy");
  if (o.codec === "hevc_videotoolbox") mux.push("-tag:v", "hvc1");
  mux.push(...COLOR_TAGS);
  if (af) mux.push("-c:a", "aac", "-b:a", `${o.audioBitrateKbps}k`);
  else mux.push("-an");
  const partPath = partPathFor(o.path);
  mux.push("-t", f(total), ...finishArgs(o, total, !!af), "-f", "mp4", partPath);
  return { stage: { runs, durations: runDurations, temps, listFile, list: temps.map(listLine).join("\n") + "\n" }, mux, partPath, outputPath: o.path, totalDuration: total };
}

/**
 * 속도 측정용 명령: 타임라인 at초부터 len초를 실제 설정 그대로 인코딩하되 결과는 버린다 (-f null).
 * 진행 정보를 0.25초마다 내보내 시작 직후를 뺀 처리 속도를 잴 수 있게 한다.
 */
export function probeArgs(p: Project, at: number, len: number): string[] {
  return probeArgsMulti(p, [at], len);
}

/**
 * 나눠 인코딩의 속도 측정용: 위치마다 len초씩, 실제와 같이 ffmpeg 하나에서 출력 여러 개로 인코딩하고 결과는 버린다.
 * 진행 정보는 출력 하나의 진행이므로, 합계 처리 속도는 잰 속도 × 위치 수다.
 */
export function probeArgsMulti(p: Project, ats: number[], len: number): string[] {
  const a = combineCommands(ats.length, (k, inputOffset, labelPrefix) => {
    const slice = sliceProject(p, ats[k], ats[k] + len);
    const b = buildCommand({ ...slice, output: { ...slice.output, path: "/dev/null/probe.mp4" } }, { inputOffset, labelPrefix });
    const i = b.args.indexOf("-moov_size");
    return [...b.args.slice(0, i >= 0 ? i : b.args.length - 3), "-f", "null", "-"];
  });
  a.splice(a.indexOf("-nostats") + 1, 0, "-stats_period", "0.25");
  return a;
}

/**
 * 원본 디코딩만 재는 명령: 타임라인 at초부터 len초를 하드웨어로 풀어 GPU에 둔 채 버린다 (읽기 + 디코딩 속도).
 * 한 번에 인코딩할 때의 한계가 디코딩이라, 이 값으로 그 원본의 "한 번에" 속도를 어림한다. 그 자리의 원본 파일도 돌려준다.
 */
export function decodeProbeArgs(p: Project, at: number, len: number): { args: string[]; path: string; duration: number } | null {
  const c = sliceProject(p, at, at + len).clips[0];
  if (!c) return null;
  const s = c.segments[0];
  return {
    path: c.path,
    duration: c.duration,
    args: ["-hide_banner", "-y", "-progress", "pipe:1", "-nostats", "-stats_period", "0.25", "-hwaccel", "videotoolbox", "-hwaccel_output_format", "videotoolbox_vld",
      "-ss", f(s.start), "-t", f(Math.min(len, s.end - s.start)), "-i", c.path, "-an", "-map", "0:v", "-f", "null", "-"],
  };
}

/** 측정 위치: 타임라인에서 len초를 잘라 쓸 수 있는 자리를 비율(0~1)에 가깝게 고른다 (짧은 조각은 건너뜀) */
export function probeAt(p: Project, frac: number, len: number): number | null {
  const segs = resolveSegments(p.clips);
  let off = 0;
  const spans: { a: number; b: number }[] = [];
  for (const s of segs) {
    const l = s.seg.end - s.seg.start;
    if (l >= len + 1) spans.push({ a: off + 0.5, b: off + l - len - 0.5 });
    off += l;
  }
  if (!spans.length) return null;
  const want = off * frac;
  let best = spans[0].a;
  let bestD = Infinity;
  for (const sp of spans) {
    const x = Math.min(Math.max(want, sp.a), sp.b);
    if (Math.abs(x - want) < bestD) {
      bestD = Math.abs(x - want);
      best = x;
    }
  }
  return best;
}
