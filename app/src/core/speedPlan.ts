import { resolveSegments } from "./buildCommand";
import { resolveStyle, unitStats } from "./color";
import { estimatedBytes } from "./eta";
import { canSplit, probeArgs, probeAt } from "./parallel";
import type { OutputSettings, Project } from "./project";

/**
 * 인코딩 속도 제안: 큐에 넣을 때 이 Mac에서 후보마다 몇 초씩 실제로 인코딩해 보고(결과는 버림)
 * 예상 시간을 계산한다. 기기·원본 위치·출력 위치·설정마다 결과가 달라서 고정값을 쓰지 않는다.
 * - 결과가 같은 방법(동시 인코딩)은 빠르면 그냥 쓰고 알려 준다
 * - 화면이 달라지는 방법(맑은 날 → 선명하게, 자동 화질 → 고정 비트레이트)은 직접 골라야 쓴다
 */

export interface Measure {
  /** runs를 동시에 돌려 시작 직후를 뺀 처리 속도(영상 초/실제 초)의 합 */
  speed(runs: string[][]): Promise<number>;
  /** 출력 폴더 쓰기 속도 MB/s (동시 인코딩은 끝에 한 번 더 쓰므로) */
  writeSpeed(dir: string): Promise<number>;
  /** 남은 용량(바이트) */
  freeSpace(dir: string): Promise<number | null>;
}

export interface Speeds {
  single: number;
  parallel?: number;
  /** 맑은 날 대신 선명하게 */
  singleV?: number;
  parallelV?: number;
  /** 출력 폴더 쓰기 MB/s */
  write?: number;
  at: number;
}

export type OptionId = "single" | "parallel" | "vivid" | "vivid-parallel" | "fixed" | "fixed-parallel";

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
}

/** 측정 길이(영상 초)와 시작 직후 제외 시간(실제 초) */
export const PROBE_LEN = 8;
export const PROBE_WARMUP = 1.0;
/** 동시 인코딩·화면이 달라지는 선택지는 이만큼 이상 빨라야 의미 있다고 본다 */
export const MIN_GAIN = 0.1;
export const MIN_GAIN_SEC = 60;
/** 동시 인코딩은 원본 디스크 상태에 따라 흔들려(외장 SD카드 실측 1.4~2.7배) 15% 이상 빠를 때만 쓴다 */
export const PARALLEL_GAIN = 0.15;
/** 측정 결과 보관 기간 */
export const CACHE_DAYS = 14;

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
    v: 2,
    size: `${o.width}x${o.height}@${Math.round(o.fps * 100) / 100}`,
    codec: o.codec,
    auto: !!o.autoQuality,
    clear: usesClear(p),
    color: o.color,
    src: volumeOf(first),
    out: volumeOf(o.path),
  });
}

export const isFresh = (s: Speeds | undefined, now: number) => !!s && now - s.at < CACHE_DAYS * 864e5;

/** 이 Mac에서 후보별 속도를 잰다 (측정 위치는 후보마다 달리 해 디스크 캐시 효과를 줄인다) */
export async function measure(p: Project, m: Measure, now: number): Promise<Speeds> {
  const at = (fr: number) => probeAt(p, fr, PROBE_LEN);
  const total = resolveSegments(p.clips).reduce((a, s) => a + s.seg.end - s.seg.start, 0);
  const one = at(0.5);
  if (one === null) throw new Error("측정할 만큼 긴 구간이 없습니다");
  const res: Speeds = { single: await m.speed([probeArgs(p, one, PROBE_LEN)]), at: now };
  const split = canSplit(p.output) && total >= 60;
  const a = at(0.25);
  const b = at(0.75);
  if (split && a !== null && b !== null) res.parallel = await m.speed([probeArgs(p, a, PROBE_LEN), probeArgs(p, b, PROBE_LEN)]);
  if (usesClear(p)) {
    const v: Project = { ...p, output: { ...p.output, skipSkyBoost: true } };
    const c = at(0.4);
    if (c !== null) res.singleV = await m.speed([probeArgs(v, c, PROBE_LEN)]);
    const d = at(0.15);
    const e = at(0.85);
    if (split && d !== null && e !== null) res.parallelV = await m.speed([probeArgs(v, d, PROBE_LEN), probeArgs(v, e, PROBE_LEN)]);
  }
  if (res.parallel || res.parallelV) res.write = await m.writeSpeed(dirOf(p.output.path)).catch(() => undefined);
  return res;
}

/** 측정값으로 선택지와 예상 시간을 만든다 */
export function makePlan(p: Project, s: Speeds, analysisSec: number, freeTemp: number | null): Plan {
  const o = p.output;
  const dur = resolveSegments(p.clips).reduce((a, x) => a + x.seg.end - x.seg.start, 0);
  const auto = !!o.autoQuality && o.vtQuality === undefined;
  const bytes = estimatedBytes(p).bytes * (o.autoQuality ? 0.8 : 1); // 자동 화질은 상한의 80% 정도로 본다
  // 동시 인코딩은 조각을 임시 폴더에 쓴 뒤 이어 붙이며 출력 위치에 한 번 더 쓴다
  const tempOk = freeTemp === null || freeTemp > bytes * 1.2;
  const joinSec = s.write ? bytes / (s.write * 1e6) : 0;
  const est = (speed: number, parallel: boolean, analysis = auto) => (analysis ? analysisSec : 0) + dur / speed + (parallel ? joinSec : 0);
  const opts: SpeedOption[] = [];
  const add = (id: OptionId, label: string, detail: string, changesLook: boolean, patch: Partial<OutputSettings>, speed: number, parallel: boolean, analysis = auto) =>
    opts.push({ id, label, detail, changesLook, patch, speed, estSec: est(speed, parallel, analysis) });

  add("single", "지금 설정 · 한 번에 인코딩", "지금까지와 같은 방식", false, {}, s.single, false);
  if (s.parallel && tempOk)
    add("parallel", "지금 설정 · 둘로 나눠 동시에 인코딩", "하드웨어 인코더 2개를 함께 써서 나눠 인코딩한 뒤 이어 붙입니다. 같은 설정·같은 화질입니다", false, { parallel: 2 }, s.parallel, true);
  const sameBest = opts.reduce((a, b) => (b.estSec < a.estSec ? b : a));
  // 동시 인코딩이 충분히 빠르지 않으면 쓰지 않는다 (이어 붙이는 시간 포함)
  const best = sameBest.id === "parallel" && opts[0].estSec - sameBest.estSec < Math.max(opts[0].estSec * PARALLEL_GAIN, 5) ? opts[0] : sameBest;

  if (s.singleV) {
    const par = s.parallelV && tempOk && est(s.parallelV, true) < est(s.singleV, false) * (1 - PARALLEL_GAIN);
    add(
      par ? "vivid-parallel" : "vivid",
      "맑은 날 대신 선명하게",
      "하늘만 골라 진하게 하는 단계를 빼서 CPU를 덜 씁니다. 하늘이 덜 깊고 전체 채도는 비슷합니다",
      true,
      par ? { skipSkyBoost: true, parallel: 2 } : { skipSkyBoost: true },
      par ? s.parallelV! : s.singleV,
      !!par,
    );
  }
  if (auto) {
    const par = best.id === "parallel";
    add(
      par ? "fixed-parallel" : "fixed",
      `자동 화질 대신 고정 비트레이트 ${o.videoBitrateMbps}Mbps`,
      "처음의 시험 인코딩(화질 분석)을 건너뜁니다. 장면에 맞춘 화질 조절은 없습니다",
      true,
      { autoQuality: undefined, ...(par ? { parallel: 2 } : {}) },
      best.speed,
      par,
      false,
    );
  }
  const faster = (x: SpeedOption) => best.estSec - x.estSec >= Math.max(best.estSec * MIN_GAIN, MIN_GAIN_SEC);
  return { options: opts, best: best.id, ask: opts.some((x) => x.changesLook && faster(x)) };
}

/** 선택을 프로젝트에 적용 (undefined 값은 지운다) */
export function applyOption(p: Project, opt: SpeedOption): Project {
  const out: OutputSettings = { ...p.output, ...opt.patch };
  for (const [k, v] of Object.entries(opt.patch)) if (v === undefined) delete (out as unknown as Record<string, unknown>)[k];
  return { ...p, output: out };
}
