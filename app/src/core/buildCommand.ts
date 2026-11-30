import { safeFpsExpr, type MusicRef, type OutputSettings, type Project, type Segment, type SourceFormat } from "./project";
import { firstSong, layoutMusic } from "./musicLayout";
import { escapeFilterPath, styleFilter, unitStats, type ColorStats } from "./color";
import { nsT } from "../i18n";

const t = nsT("engine");

export interface BuiltCommand {
  /** 최종(마지막) 패스 ffmpeg 인자 (셸을 거치지 않으므로 인용/이스케이프 불필요) */
  args: string[];
  /** 2-pass 인코딩의 선행 패스들 (없으면 빈 배열). 실행 순서대로. */
  prePasses: string[][];
  /** 2-pass 로그 파일 접두사 (끝난 뒤 정리용). 멀티패스가 아니면 null */
  passLogPrefix: string | null;
  /** 인코딩 중에 쓰는 임시 파일 (성공하면 outputPath로 이름을 바꾸고, 실패/취소면 삭제) */
  partPath: string;
  /** 최종 출력 파일 */
  outputPath: string;
  /** 최종 영상 길이(초) — 진행률 계산용 */
  totalDuration: number;
  warnings: string[];
}

export interface BuildOptions {
  /** 멀티패스 로그를 둘 임시 폴더 (기본 /tmp) */
  tmpDir?: string;
  /**
   * 여러 명령을 ffmpeg 하나로 합칠 때(나눠 인코딩): 이 명령의 입력 번호를 이만큼 밀고, 필터 이름 앞에 labelPrefix를 붙인다.
   * 영상만 있는 명령에서만 쓴다.
   */
  inputOffset?: number;
  labelPrefix?: string;
}

/** 모든 명령의 앞부분 (진행 정보를 표준 출력으로) */
export const CMD_HEAD = ["-hide_banner", "-y", "-progress", "pipe:1", "-nostats"];

const EPS = 1e-3;

/** 클립별 실제 사용 구간. segments가 비면 전체. */
export function resolveSegments(
  clips: Project["clips"],
): { clipIndex: number; seg: Segment }[] {
  const out: { clipIndex: number; seg: Segment }[] = [];
  clips.forEach((c, clipIndex) => {
    const segs = c.segments.length ? c.segments : [{ start: 0, end: c.duration }];
    for (const s of segs) {
      if (!(s.end > s.start + EPS)) throw new Error(t("segment.invalid", { path: c.path, start: s.start, end: s.end }));
      if (s.start < -EPS || s.end > c.duration + 0.5)
        throw new Error(t("segment.outOfRange", { path: c.path, start: s.start, end: s.end, duration: c.duration }));
      const seg = { start: Math.max(0, s.start), end: Math.min(s.end, c.duration) };
      // 가위로 나눈 조각(같은 파일에서 바로 이어지는 구간)은 하나로 합쳐 인코딩한다 → 이음새·프레임 중복 없음
      const last = out[out.length - 1];
      if (last && last.clipIndex === clipIndex && Math.abs(last.seg.end - seg.start) < 1e-3) last.seg = { start: last.seg.start, end: seg.end };
      else out.push({ clipIndex, seg });
    }
  });
  return out;
}

const f = (n: number) => String(Math.round(n * 1000) / 1000);
/** 원본 탐색 위치·길이: 나눠 인코딩의 조각 경계가 프레임 사이(약 16ms)에 정확히 떨어지도록 마이크로초까지 */
const ft = (n: number) => String(Math.round(n * 1e6) / 1e6);

/**
 * 클립(입력)별 색 보정 필터. 자동: 분석한 고정 보정값(강도 반영) / LUT: lut3d.
 * 프레임마다 바뀌지 않아 깜빡임이 없고, 파일마다 다른 촬영 조건을 따로 맞춘다. 컴파운드는 구성원 모두 같은 값(stats).
 */
function clipColorFilter(o: OutputSettings, clip: Project["clips"][number], stats: ColorStats | undefined, tag: string): string | null {
  if (clip.colorStyle === "none") return null; // 이 파일(컴파운드)은 보정 없음 (LUT 모드에서도)
  if (o.color === "auto" && stats) return styleFilter(stats, o.colorStrength ?? 0.7, clip.colorStyle ?? o.colorStyle ?? "auto", tag);
  if (o.color === "lut" && o.lutPath) return `lut3d=file=${escapeFilterPath(o.lutPath)},scale=out_range=limited,format=yuv420p`;
  return null;
}

/**
 * 원본이 이미 출력 규격인지: 크기가 같고, 리미티드 레인지로 확인됐고, 화소 비율 1:1이고, 가로세로가 바뀌는 회전이 없음.
 * 이때 scale/pad는 크기도 색 범위도 바꾸지 않으므로 건너뛰어도 결과가 같다(4K 프레임마다 도는 CPU 작업이 준다).
 * 모르는 값이 하나라도 있으면(예전에 넣은 파일 등) 맞추는 쪽을 택한다.
 */
export function matchesOutput(src: SourceFormat | undefined, o: Pick<OutputSettings, "width" | "height">): boolean {
  if (!src || src.width !== o.width || src.height !== o.height || src.colorRange !== "tv") return false;
  if (src.sar && src.sar !== "1:1" && src.sar !== "0:1") return false;
  return !src.rotation || Math.abs(src.rotation) % 180 === 0;
}

/**
 * 각 구간을 출력 규격(해상도, fps, 리미티드 레인지)으로 맞추는 필터 체인 — 샘플 분석에서도 동일하게 사용.
 * src: 원본 규격. 이미 출력 규격이면 scale/pad를 뺀다.
 */
export function normFilter(o: Pick<OutputSettings, "width" | "height" | "fps" | "fpsExpr">, src?: SourceFormat): string {
  const fit = matchesOutput(src, o)
    ? ""
    : `scale=${o.width}:${o.height}:force_original_aspect_ratio=decrease:out_range=limited,` +
      `pad=${o.width}:${o.height}:(ow-iw)/2:(oh-ih)/2,`;
  return `${fit}setsar=1,fps=${safeFpsExpr(o.fpsExpr) ?? f(o.fps)},format=yuv420p`;
}

/**
 * 음악 페이드인(영상 시작)·페이드아웃(영상 끝) 길이. 둘을 합쳐 영상보다 길면 비율대로 줄여 겹치지 않게 한다.
 */
export function musicFades(o: Pick<OutputSettings, "musicFadeInSec" | "musicFadeOutSec">, total: number) {
  let fadeIn = Math.max(0, o.musicFadeInSec ?? 0);
  let fadeOut = Math.max(0, o.musicFadeOutSec);
  if (fadeIn + fadeOut > total && fadeIn + fadeOut > 0) {
    const k = total / (fadeIn + fadeOut);
    fadeIn *= k;
    fadeOut *= k;
  }
  return { fadeIn, fadeOut };
}

/**
 * 원본 디코딩을 하드웨어(VideoToolbox)로. CPU로 푼 것과 화면이 비트 단위로 같고 CPU 사용이 절반으로 준다.
 * 하드웨어가 못 푸는 형식이면 ffmpeg가 알아서 CPU 디코딩으로 돌아간다.
 */
export const HW_DECODE = ["-hwaccel", "videotoolbox"];
/**
 * 하드웨어 인코더 속도 우선: M4 Max 4K60 측정 1.85배 → 2.33배, 같은 q에서 VMAF -0.2.
 * 자동 화질은 시험 인코딩에도 같은 옵션을 써서 목표 화질을 그대로 맞춘다.
 */
export const VT_SPEED = ["-prio_speed", "1"];

/** 인코딩 중 임시 파일 경로 */
export const partPathFor = (outputPath: string) => `${outputPath}.part`;

/** 자동 화질을 켠 상태에서 아직 분석 전이면 쓰는 임시 품질값 (검증/미리보기용) */
export const DEFAULT_VT_QUALITY = 50;

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/** 코덱별 인코더 인자. pass: 소프트웨어 2-pass일 때 1 또는 2 */
function encoderArgs(o: OutputSettings, warnings: string[], pass?: { n: 1 | 2; log: string }): string[] {
  const ten = o.tenBit !== false;
  const a: string[] = ["-c:v", o.codec];
  if (o.codec === "hevc_videotoolbox") {
    const q = o.vtQuality ?? (o.autoQuality ? DEFAULT_VT_QUALITY : undefined);
    if (q !== undefined) a.push("-q:v", String(q));
    else a.push("-b:v", `${o.videoBitrateMbps}M`);
    if (ten) a.push("-profile:v", "main10", "-pix_fmt", "p010le");
    else a.push("-pix_fmt", "yuv420p");
    a.push("-tag:v", "hvc1", ...VT_SPEED);
    if (o.multiPass) warnings.push(t("warn.hwNoMultiPass"));
  } else if (o.codec === "h264_videotoolbox") {
    a.push("-b:v", `${o.videoBitrateMbps}M`, "-pix_fmt", "yuv420p", ...VT_SPEED);
    if (o.multiPass) warnings.push(t("warn.hwNoMultiPass"));
  } else {
    const hevc = o.codec === "libx265";
    a.push("-preset", "medium", "-b:v", `${o.videoBitrateMbps}M`, "-pix_fmt", hevc && ten ? "yuv420p10le" : "yuv420p");
    if (hevc) a.push("-tag:v", "hvc1");
    if (pass) a.push("-pass", String(pass.n), "-passlogfile", pass.log);
  }
  return a;
}

/** 음악 배치: 순서대로 깔고, 반복 채우기면 모자란 만큼 처음 곡부터 다시 (입력으로 넣을 곡 순서) */
export function musicSequence(p: Project, totalDuration: number) {
  const music = layoutMusic(p.music.map((m) => m.duration), totalDuration, p.output.musicRepeat ?? false, p.output.musicShuffle, firstSong(p.music));
  const seq = p.music.length ? (music.placements.length ? music.placements.map((x) => p.music[x.index]) : p.music) : [];
  return { seq, silence: music.silence };
}

/** 음악 크기 맞추기의 목표 (LUFS). 온라인 영상에서 흔히 쓰는 크기 */
export const MUSIC_TARGET_LUFS = -16;

/** 곡을 목표 크기로 맞추는 데 필요한 증감(dB). 모르는 곡·무음은 0. 너무 조용한 곡을 지나치게 키우지 않도록 +15dB까지 */
export function normalizeGainDb(loudness: number | undefined): number {
  if (loudness === undefined || !Number.isFinite(loudness) || loudness <= -60) return 0;
  return Math.round(Math.max(-20, Math.min(15, MUSIC_TARGET_LUFS - loudness)) * 10) / 10;
}

/** 음악 입력들(firstInput번부터)을 이어 영상 길이에 맞추고 페이드인·아웃하는 필터 → [out] (기본 [aout]) */
export function musicFilter(o: OutputSettings, music: MusicRef[], firstInput: number, totalDuration: number, out = "aout"): string {
  const parts: string[] = [];
  const count = music.length;
  const gains = music.map((m) => (o.musicNormalize ? normalizeGainDb(m.loudness) : 0));
  for (let j = 0; j < count; j++)
    parts.push(`[${firstInput + j}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo${gains[j] ? `,volume=${gains[j]}dB` : ""}[a${j}]`);
  const aIn = Array.from({ length: count }, (_, j) => `[a${j}]`).join("");
  const { fadeIn, fadeOut } = musicFades(o, totalDuration);
  parts.push(
    `${aIn}concat=n=${count}:v=0:a=1,apad=whole_dur=${f(totalDuration)},atrim=0:${f(totalDuration)},` +
      (fadeIn > 0 ? `afade=t=in:st=0:d=${f(fadeIn)},` : "") +
      `afade=t=out:st=${f(Math.max(0, totalDuration - fadeOut))}:d=${f(fadeOut)}` +
      ((o.musicVolume ?? 1) !== 1 ? `,volume=${f(o.musicVolume!)}` : "") +
      // 크기를 키운 곡의 큰 소리가 찢어지지 않게 -1dB에서 눌러 준다 (자동 크기 조절은 끔)
      (o.musicNormalize ? ",alimiter=limit=0.891:level=0:latency=1" : "") +
      `[${out}]`,
  );
  return parts.join(";");
}

/**
 * 출력 소리 필터 → [aout]. 없으면 null (무음 출력).
 * - 음악만: 음악을 영상 길이에 맞춰 이어 붙임 (원본 소리는 뺌)
 * - 원본 소리 유지: 구간마다 원본 소리를 잘라 이어 붙임 (소리가 없는 원본은 같은 길이의 무음). 음악이 있으면 섞는다
 * segAudio(k): k번째 구간의 원본 소리가 든 입력 번호. musicFirst: 첫 음악 입력 번호.
 */
export function audioFilter(p: Project, segs: { clipIndex: number; seg: Segment }[], segAudio: (k: number) => number, musicFirst: number, total: number): string | null {
  const o = p.output;
  const music = musicSequence(p, total).seq;
  const keep = o.originalAudio === "keep";
  if (!keep) return music.length ? musicFilter(o, music, musicFirst, total) : null;
  const parts: string[] = [];
  segs.forEach(({ clipIndex, seg }, k) => {
    const len = f(seg.end - seg.start);
    parts.push(
      p.clips[clipIndex].hasAudio
        ? `[${segAudio(k)}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${len},atrim=0:${len}[o${k}]`
        : `anullsrc=r=48000:cl=stereo,atrim=0:${len},aformat=sample_fmts=fltp[o${k}]`,
    );
  });
  const vol = (o.originalVolume ?? 1) !== 1 ? `,volume=${f(o.originalVolume!)}` : "";
  const ins = segs.map((_, k) => `[o${k}]`).join("");
  if (!music.length) {
    parts.push(`${ins}concat=n=${segs.length}:v=0:a=1${vol},atrim=0:${f(total)}[aout]`);
    return parts.join(";");
  }
  parts.push(`${ins}concat=n=${segs.length}:v=0:a=1${vol}[orig]`);
  parts.push(musicFilter(o, music, musicFirst, total, "mus"));
  // 섞을 때 크기를 줄이지 않는다(normalize=0): 원본·음악 크기는 각각의 볼륨으로 정한다
  parts.push(`[orig][mus]amix=inputs=2:duration=first:normalize=0,atrim=0:${f(total)}[aout]`);
  return parts.join(";");
}

/**
 * 색인(moov) 자리를 파일 앞에 미리 잡아 둘 크기(바이트).
 * 예전에는 -movflags +faststart로 끝까지 쓴 뒤 색인을 앞으로 옮기며 파일 전체를 다시 썼다. NAS에서는 그 시간이
 * 4GB에 20초쯤 더 걸렸다(docs/encode-optimization-plan.md 10절). 자리를 미리 잡으면 다시 쓰지 않아도 색인이 앞에 온다.
 * 모자라면 ffmpeg가 마지막에 실패하므로(앱은 이때 faststart로 한 번 더 시도한다), 샘플 하나에 48바이트(실측 약 11바이트)와
 * 64KB 여유로 넉넉히 잡는다. 34분 4K60 영상이면 10MB 남짓으로 출력 크기의 0.1%도 안 된다.
 */
export function moovReserve(totalDuration: number, fps: number, hasAudio: boolean): number {
  const video = Math.ceil(totalDuration * fps) + 2;
  const audio = hasAudio ? Math.ceil((totalDuration * 48000) / 1024) + 2 : 0; // AAC 48kHz, 프레임당 1024샘플
  const bytes = (video + audio) * 48 + 65536;
  return Math.ceil(bytes / 4096) * 4096;
}

/** 출력 프레임레이트: 정확한 분수 식이 있으면 그것으로 */
export const outputFps = (o: Pick<OutputSettings, "fps" | "fpsExpr">) => {
  const m = o.fpsExpr?.match(/^(\d+)\/(\d+)$/);
  return m ? Number(m[1]) / Number(m[2]) : o.fps;
};

/** 최종 mp4의 마무리: 색인 자리를 앞에 미리 잡아 둔다 (+faststart처럼 색인이 앞에 오되 파일을 다시 쓰지 않음) */
export const finishArgs = (o: Pick<OutputSettings, "fps" | "fpsExpr">, totalDuration: number, hasAudio: boolean) => [
  "-moov_size", String(moovReserve(totalDuration, outputFps(o), hasAudio)),
];

/** 출력 색 규격 태그: 폰/카메라 원본은 풀레인지(yuvj)인 경우가 많아 방송 규격(리미티드 tv, BT.709)으로 통일 */
export const COLOR_TAGS = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];

export function buildCommand(p: Project, opts: BuildOptions = {}): BuiltCommand {
  if (!p.clips.length) throw new Error(t("build.noClips"));
  const warnings: string[] = [];
  const o = p.output;
  const segs = resolveSegments(p.clips);
  const totalDuration = segs.reduce((a, s) => a + (s.seg.end - s.seg.start), 0);
  const hasMusic = p.music.length > 0;
  const keep = o.originalAudio === "keep";
  const hasAudioOut = hasMusic || keep;
  const music = musicSequence(p, totalDuration);
  const musicSeq = music.seq;
  const software = o.codec === "libx264" || o.codec === "libx265";
  const multiPass = !!o.multiPass && software;
  const passLog = `${opts.tmpDir ?? "/tmp"}/dadumi-${hash(o.path)}`;

  const inputs = (withAudio: boolean): string[] => {
    const a: string[] = [];
    // 구간마다 별도 입력: 입력 단계 -ss/-t 로 빠르게 탐색 (긴 4K 원본에서 trim 필터는 앞부터 디코딩해 매우 느림)
    segs.forEach(({ clipIndex, seg }) => a.push(...HW_DECODE, "-ss", ft(seg.start), "-t", ft(seg.end - seg.start), "-i", p.clips[clipIndex].path));
    if (withAudio) musicSeq.forEach((m) => a.push("-i", m.path));
    return a;
  };

  const off = opts.inputOffset ?? 0;
  const L = opts.labelPrefix ?? "";
  const vout = `[${L}vout]`;
  const graph = (withAudio: boolean): string => {
    const filters: string[] = [];
    const n = segs.length;
    const statsOf = unitStats(p.clips, (c) => c.colorStats);
    for (let i = 0; i < n; i++) {
      const clip = p.clips[segs[i].clipIndex];
      const cf = clipColorFilter(o, clip, statsOf(clip), `${L}c${i}`);
      filters.push(`[${off + i}:v]setpts=PTS-STARTPTS,${normFilter(o, clip)}${cf ? `,${cf}` : ""}[${L}v${i}]`);
    }
    const vIn = Array.from({ length: n }, (_, i) => `[${L}v${i}]`).join("");
    filters.push(`${vIn}concat=n=${n}:v=1:a=0${vout}`);
    if (withAudio) {
      const af = audioFilter(p, segs, (k) => k, n, totalDuration);
      if (af) filters.push(af);
    }
    return filters.join(";");
  };

  if (o.color === "auto") {
    const pending = p.clips.filter((c) => !c.colorStats).length;
    if (pending) warnings.push(t("warn.colorPending", { count: pending }));
  }
  if (o.color === "lut" && !o.lutPath) warnings.push(t("warn.noLut"));
  if (hasMusic) {
    if (music.silence > EPS && !keep)
      warnings.push(t("warn.musicShort", { total: f(totalDuration), silence: f(music.silence) }));
  } else if (!keep) {
    warnings.push(t("warn.noMusic"));
  }
  if (o.musicNormalize) {
    const unknown = p.music.filter((m) => m.loudness === undefined).length;
    if (unknown) warnings.push(t("warn.loudnessUnknown", { count: unknown }));
  }
  if (keep && !p.clips.some((c) => c.hasAudio)) warnings.push(t("warn.keepNoAudio"));

  if ((off || L) && hasAudioOut) throw new Error(t("build.noAudioInMerged"));
  const head = CMD_HEAD;
  const tags = COLOR_TAGS;

  const prePasses: string[][] = [];
  if (multiPass) {
    prePasses.push([
      ...head, ...inputs(false), "-filter_complex", graph(false), "-map", vout,
      ...encoderArgs(o, warnings, { n: 1, log: passLog }), ...tags, "-an", "-t", f(totalDuration), "-f", "null", "/dev/null",
    ]);
  }

  const args = [...head, ...inputs(hasMusic), "-filter_complex", graph(hasAudioOut), "-map", vout];
  if (hasAudioOut) args.push("-map", "[aout]");
  args.push(...encoderArgs(o, warnings, multiPass ? { n: 2, log: passLog } : undefined), ...tags);
  if (hasAudioOut) args.push("-c:a", "aac", "-b:a", `${o.audioBitrateKbps}k`);
  // 미완성 파일이 최종 이름으로 남지 않도록 임시 이름(.part)으로 쓴다. 확장자가 mp4가 아니므로 형식을 지정한다.
  const partPath = partPathFor(o.path);
  args.push("-t", f(totalDuration), ...finishArgs(o, totalDuration, hasAudioOut), "-f", "mp4", partPath);

  return { args, prePasses, passLogPrefix: multiPass ? passLog : null, partPath, outputPath: o.path, totalDuration, warnings };
}
