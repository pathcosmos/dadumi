import { resolveSegments } from "./buildCommand";
import { resolveStyle, unitStats } from "./color";
import { estimatedBytes } from "./eta";
import { canSplit, probeArgs, probeArgsMulti, probeAt } from "./parallel";
import type { OutputSettings, Project } from "./project";
import { nsT } from "../i18n";

const t = nsT("engine");

/**
 * 인코딩 속도 제안: 큐에 넣을 때 방식마다 예상 시간을 계산해 가장 빠른 것을 고른다.
 * 속도값은 ① 같은 조건으로 끝난 작업의 실제 속도 ② 기기 프로필(deviceProfile.ts)과 원본의 짧은 확인으로 계산한 값
 * ③ 프로필이 없거나 예상이 많이 틀렸을 때, 또는 나눠 인코딩의 실제 값이 없는 긴 작업(PROBE_MIN_SEC)일 때 직접 잰 값 순으로 쓴다
 * (어느 것을 쓸지는 speedSource). 기기별 고정값은 쓰지 않는다.
 * - 결과가 같은 방법(동시 인코딩)은 빠르면 그냥 쓰고 알려 준다
 * - 화면이 달라지는 방법(자동 화질 → 고정 비트레이트)은 직접 골라야 쓴다
 */

export interface Measure {
  /** runs를 동시에 돌려 시작 직후를 뺀 처리 속도(영상 초/실제 초)의 합 */
  speed(runs: string[][]): Promise<number>;
  /** 출력 폴더 쓰기 속도 MB/s (동시 인코딩은 끝에 한 번 더 쓰므로) */
  writeSpeed(dir: string): Promise<number>;
  /** 남은 용량(바이트) */
  freeSpace(dir: string): Promise<number | null>;
}

/** n개로 나눴을 때의 처리 속도 한 건 */
export interface SpeedEntry {
  /** 영상 초 / 실제 초 */
  speed: number;
  at: number;
  /** job: 끝난 작업의 실제 속도 / probe: 큐에 넣을 때 직접 잰 값 / model: 기기 프로필로 계산한 값 */
  from: "job" | "probe" | "model";
  /** 이어 붙여 쓰는 시간까지 들어 있는 값인지 (끝난 작업의 속도) */
  inclJoin?: boolean;
}
/** 나누는 개수 → 속도 */
export type SpeedSet = Record<number, SpeedEntry>;
/** 조건(cacheKey) → 나누는 개수 → 속도. 끝난 작업과 직접 잰 값만 보관한다 */
export type SpeedBook = Record<string, SpeedSet>;

export type OptionId = "single" | "parallel" | "fixed" | "fixed-parallel";

export interface SpeedOption {
  id: OptionId;
  label: string;
  detail: string;
  /** 화면(결과)이 달라지는지 */
  changesLook: boolean;
  /** 이 선택으로 출력 설정에 덧붙일 값 */
  patch: Partial<OutputSettings>;
  /** 인코딩 처리 속도 (영상 초/실제 초) */
  speed: number;
  /** 예상 전체 시간(초): 화질 분석 + 인코딩 (+ 동시 인코딩은 이어 붙여 쓰는 시간) */
  estSec: number;
}

export interface Plan {
  options: SpeedOption[];
  /** 기본 선택: 결과가 같은 것 중 가장 빠른 것 */
  best: OptionId;
  /** 화면이 달라지는 선택지가 눈에 띄게 빠를 때만 물어본다 */
  ask: boolean;
  /** 동시 인코딩 선택지의 나누는 개수 (없으면 1) */
  split: number;
}

/** 측정 길이(영상 초)와 시작 직후 제외 시간(실제 초) */
export const PROBE_LEN = 8;
export const PROBE_WARMUP = 1.0;
/** 동시 인코딩·화면이 달라지는 선택지는 이만큼 이상 빨라야 의미 있다고 본다 */
export const MIN_GAIN = 0.1;
export const MIN_GAIN_SEC = 60;
/** 동시 인코딩은 원본 디스크 상태에 따라 흔들려(외장 SD카드 실측 1.4~2.7배) 15% 이상 빠를 때만 쓴다 */
export const PARALLEL_GAIN = 0.15;
/** 측정 결과 보관 기간: 직접 잰 값 14일, 끝난 작업의 실제 속도 30일 */
export const CACHE_DAYS = 14;
export const JOB_DAYS = 30;
/** 예상과 실제가 이만큼 넘게 다르면 다음에 직접 다시 잰다 */
export const REPROBE_AT = 0.2;

// 속도 기억(cacheKey)에 들어가는 값이라 번역하지 않는다 (바꾸면 저장된 측정값을 못 찾는다)
const volumeOf = (p: string) => (p.startsWith("/Volumes/") ? p.split("/").slice(0, 3).join("/") : "내장 디스크");
export const dirOf = (p: string) => p.replace(/\/[^/]*$/, "") || "/";

/** 이 프로젝트에 맑은 날 스타일이 쓰이는지 (선명하게로 바꾸는 선택지를 낼지) */
export function usesClear(p: Project): boolean {
  if (p.output.color !== "auto") return false;
  const statsOf = unitStats(p.clips, (c) => c.colorStats);
  return p.clips.some((c) => {
    const st = statsOf(c);
    const style = c.colorStyle ?? p.output.colorStyle ?? "auto";
    return !!st && style !== "none" && resolveStyle(style, st) === "clear";
  });
}

/** 측정 결과를 다시 쓸 수 있는 조건 (같은 기기의 같은 조건) */
export function cacheKey(p: Project): string {
  const o = p.output;
  const first = p.clips[0]?.path ?? "";
  return JSON.stringify({
    // 5: 나눠 인코딩을 ffmpeg 하나로 바꿈 (11절). 그 전에 기억한 나눠 인코딩 속도는 느린 상태가 섞여 있어 버린다
    v: 5,
    size: `${o.width}x${o.height}@${Math.round(o.fps * 100) / 100}`,
    codec: o.codec,
    auto: !!o.autoQuality,
    clear: usesClear(p),
    color: o.color,
    src: volumeOf(first),
    out: volumeOf(o.path),
  });
}

/** 아직 쓸 수 있는 보관값만 */
export function freshEntries(set: SpeedSet | undefined, now: number): SpeedSet {
  const out: SpeedSet = {};
  for (const [n, e] of Object.entries(set ?? {})) {
    const days = e.from === "job" ? JOB_DAYS : CACHE_DAYS;
    if (e.speed > 0 && now - e.at < days * 864e5) out[Number(n)] = e;
  }
  return out;
}

/** 끝난 작업의 실제 속도를 기억한다 (이어 붙이기까지 포함한 값) */
export function learn(book: SpeedBook, key: string, n: number, speed: number, now: number): SpeedBook {
  if (!(speed > 0.02 && speed < 100)) return book;
  return { ...book, [key]: { ...(book[key] ?? {}), [n]: { speed, at: now, from: "job", inclJoin: true } } };
}

export const needsReprobe = (expected: number | undefined, actual: number) => !!expected && Math.abs(actual / expected - 1) > REPROBE_AT;

/**
 * 이만큼(영상 초) 이상 긴 작업은 나눌지를 기기 프로필 대신 이 원본을 직접 재서 정한다 (10~20초).
 * 프로필은 합성 시험 영상으로 재서, 기기에 따라 한 번에 속도를 높게·나눠서 속도를 낮게 볼 수 있다
 * (M6: 프로필로는 한 번에, 실제로는 둘로가 11~26% 빠름. 실제 원본 8초 측정은 실제 작업과 맞음. 문서 14절).
 * 긴 작업은 측정 시간보다 잘못 고른 손해가 훨씬 크다.
 */
export const PROBE_MIN_SEC = 300;

/**
 * 직접 잰 값을 보관값에 더한다. 끝난 작업의 실제 속도는 덮어쓰지 않는다: 직접 측정은 출력을 쓰지 않아
 * 출력 드라이브에 쓰며 느려지는 한 번에 인코딩을 빠르게 본다 (외장 → 외장: 직접 잰 값 3.19배, 실제 2.69배. 문서 14절)
 */
export function mergeProbe(known: SpeedSet, got: SpeedSet): SpeedSet {
  const out: SpeedSet = { ...known };
  for (const [n, e] of Object.entries(got)) if (known[Number(n)]?.from !== "job") out[Number(n)] = e;
  return out;
}

/** 속도값을 어디서 얻을지. probe: 직접 잰다 / model: 기기 프로필로 계산 / known: 보관값만 쓴다 */
export type SpeedSource = "probe" | "model" | "known";

export function speedSource(c: {
  busy: boolean;
  /** 지난 예상이 실제와 많이 달라 다시 재야 함 */
  reprobe: boolean;
  hasProfile: boolean;
  /** 보관값 (끝난 작업·직접 잰 값) */
  known: SpeedSet;
  /** 나눠 인코딩이 가능한 작업인지 */
  splittable: boolean;
  /** 작업 길이(영상 초) */
  duration: number;
}): SpeedSource {
  const haveSplit = Object.keys(c.known).some((n) => Number(n) >= 2);
  if (!c.busy) {
    if (c.reprobe || (!c.hasProfile && !c.known[1])) return "probe";
    // 긴 작업인데 나눠 인코딩의 실제 값이 없으면 (한 번에만 끝내 본 조건 포함) 직접 잰다
    if (c.splittable && c.duration >= PROBE_MIN_SEC && !haveSplit) return "probe";
  }
  if (c.hasProfile && (!c.known[1] || (c.splittable && !haveSplit))) return "model";
  return "known";
}

/**
 * 이 Mac에서 직접 잰다: 한 번에, 그리고 counts에 든 개수로 나눠 동시에 (측정 위치는 달리 해 디스크 캐시 효과를 줄인다).
 * 기기 프로필이 없거나 예상이 실제와 많이 달랐을 때 쓴다.
 */
export async function measure(
  p: Project,
  m: Measure,
  now: number,
  counts: number[] = [2],
  /** 측정 하나를 시작할 때마다 (n: 나누는 개수, len: 재는 영상 길이 초). 던지면 거기서 멈춘다 (취소) */
  onStep?: (n: number, len: number) => void,
): Promise<SpeedSet> {
  const at = (fr: number) => probeAt(p, fr, PROBE_LEN);
  const total = resolveSegments(p.clips).reduce((a, s) => a + s.seg.end - s.seg.start, 0);
  const one = at(0.5);
  if (one === null) throw new Error(t("plan.noLongSegment"));
  onStep?.(1, PROBE_LEN);
  const res: SpeedSet = { 1: { speed: await m.speed([probeArgs(p, one, PROBE_LEN)]), at: now, from: "probe" } };
  if (!(canSplit(p.output) && total >= 60)) return res;
  for (const n of counts) {
    const pos = Array.from({ length: n }, (_, i) => at((i + 0.3) / n));
    if (n < 2 || pos.some((x) => x === null)) continue;
    onStep?.(n, PROBE_LEN);
    // 실제 나눠 인코딩과 같이 ffmpeg 하나로 (진행 정보는 조각 하나의 진행이라 조각 수를 곱한다)
    res[n] = { speed: n * (await m.speed([probeArgsMulti(p, pos as number[], PROBE_LEN)])), at: now, from: "probe" };
  }
  return res;
}

/** 속도값으로 선택지와 예상 시간을 만든다. writeMBps: 출력 폴더 쓰기 속도 (동시 인코딩은 끝에 한 번 더 쓴다) */
export function makePlan(p: Project, speeds: SpeedSet, analysisSec: number, freeTemp: number | null, writeMBps?: number): Plan {
  const o = p.output;
  const dur = resolveSegments(p.clips).reduce((a, x) => a + x.seg.end - x.seg.start, 0);
  const auto = !!o.autoQuality && o.vtQuality === undefined;
  const bytes = estimatedBytes(p).bytes * (o.autoQuality ? 0.8 : 1); // 자동 화질은 상한의 80% 정도로 본다
  // 동시 인코딩은 조각을 임시 폴더에 쓴 뒤 이어 붙이며 출력 위치에 한 번 쓴다 (색인 자리를 미리 잡아 다시 쓰지 않으므로
  // 출력 크기 ÷ 쓰기 속도). 한 번에 인코딩은 인코딩하는 동안 나눠 쓰므로 끝난 뒤 붙는 시간이 없다 (10절 측정)
  const tempOk = freeTemp === null || freeTemp > bytes * 1.2;
  const joinSec = writeMBps ? bytes / (writeMBps * 1e6) : 0;
  const est = (n: number, analysis = auto) => (analysis ? analysisSec : 0) + dur / speeds[n].speed + (n > 1 && !speeds[n].inclJoin ? joinSec : 0);
  const opts: SpeedOption[] = [];
  const add = (id: OptionId, label: string, detail: string, changesLook: boolean, patch: Partial<OutputSettings>, n: number, analysis = auto) =>
    opts.push({ id, label, detail, changesLook, patch, speed: speeds[n].speed, estSec: est(n, analysis) });

  add("single", t("plan.single"), t("plan.singleDetail"), false, {}, 1);
  // 나누는 개수: 더 많이 나누는 쪽이 5% 이상 빠를 때만 늘린다
  let split = 0;
  if (tempOk && canSplit(o) && dur >= 60)
    for (const n of Object.keys(speeds).map(Number).filter((x) => x >= 2).sort((a, b) => a - b)) if (!split || est(n) < est(split) * 0.95) split = n;
  if (split)
    add("parallel", t("plan.parallel", { count: split }), t("plan.parallelDetail"), false, { parallel: split }, split);
  // 동시 인코딩이 충분히 빠르지 않으면 쓰지 않는다 (이어 붙이는 시간 포함)
  const useSplit = !!split && opts[0].estSec - opts[1].estSec >= Math.max(opts[0].estSec * PARALLEL_GAIN, 5);
  const best = useSplit ? opts[1] : opts[0];

  if (auto)
    add(
      useSplit ? "fixed-parallel" : "fixed",
      t("plan.fixed", { mbps: o.videoBitrateMbps }),
      t("plan.fixedDetail"),
      true,
      { autoQuality: undefined, ...(useSplit ? { parallel: split } : {}) },
      useSplit ? split : 1,
      false,
    );
  const faster = (x: SpeedOption) => best.estSec - x.estSec >= Math.max(best.estSec * MIN_GAIN, MIN_GAIN_SEC);
  return { options: opts, best: best.id, ask: opts.some((x) => x.changesLook && faster(x)), split: split || 1 };
}

/** 선택을 프로젝트에 적용 (undefined 값은 지운다) */
export function applyOption(p: Project, opt: SpeedOption): Project {
  const out: OutputSettings = { ...p.output, ...opt.patch };
  for (const [k, v] of Object.entries(opt.patch)) if (v === undefined) delete (out as unknown as Record<string, unknown>)[k];
  return { ...p, output: out };
}
