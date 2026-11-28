/**
 * 기기 프로필: 이 Mac의 하드웨어 디코더·인코더가 한 번에, 그리고 여러 개 동시에 얼마나 처리하는지 잰 값.
 * 환경 점검 때 앱이 만든 시험 영상(4K 60fps)으로 20초쯤 재서 저장하고, 큐에 넣을 때 나누는 개수를 정하는 데 쓴다.
 *
 * 측정에서 배운 것 (docs/encode-optimization-plan.md 6절):
 * - 한 번에 인코딩하면 스트림 하나의 디코딩 속도가 한계다 (디코더는 여러 개를 돌리면 그만큼 늘어난다)
 * - 나눠서 동시에 인코딩하면 하드웨어 인코더의 총 처리량이 한계다 (기기마다 다르다)
 * 그래서 n개로 나눈 속도 ≈ min(n × 한 번에 속도, 인코더 n개 총량, 원본 읽기 한계) 로 본다.
 */
import { nsT } from "../i18n";

const t = nsT("engine");

export const BASIS = { width: 3840, height: 2160, fpsExpr: "60000/1001", fps: 60000 / 1001 };
export const BASIS_PX = BASIS.width * BASIS.height * BASIS.fps;
/** 재 보는 최대 동시 수 */
export const MAX_SPLIT = 3;
export const PROFILE_VERSION = 1;
export const PROFILE_DAYS = 90;

export interface DeviceProfile {
  v: number;
  at: number;
  /** 어느 기기·ffmpeg에서 잰 값인지 (바뀌면 다시 잰다) */
  id: string;
  /** HEVC 10bit 하드웨어 인코더 총 처리 속도: [1개, 2개 동시, 3개 동시] — 4K 60fps 기준 배속 */
  enc: number[];
  /** HEVC 하드웨어 디코더 총 처리 속도: [1개, 2개 동시] — 4K 60fps 100Mbps 시험 영상 기준 배속 */
  dec: number[];
}

export const profileValid = (p: DeviceProfile | null | undefined, id: string, now: number): p is DeviceProfile =>
  !!p && p.v === PROFILE_VERSION && p.id === id && now - p.at < PROFILE_DAYS * 864e5 && p.enc?.length === MAX_SPLIT && p.dec?.length === 2 && p.enc.every((x) => x > 0);

export interface BenchBackend {
  /** ffmpeg를 한 번 실행 (시험 영상 만들기) */
  run(args: string[]): Promise<{ ok: boolean; output: string }>;
  /** runs를 동시에 돌려 시작 직후를 뺀 처리 속도의 합 */
  speed(runs: string[][]): Promise<number>;
  remove(path: string): Promise<void>;
}

const HEAD = ["-hide_banner", "-y", "-progress", "pipe:1", "-nostats", "-stats_period", "0.25"];
const ENC = ["-c:v", "hevc_videotoolbox", "-q:v", "50", "-profile:v", "main10", "-pix_fmt", "p010le", "-tag:v", "hvc1", "-prio_speed", "1"];
export const KEEP_ON_GPU = ["-hwaccel", "videotoolbox", "-hwaccel_output_format", "videotoolbox_vld"];

/** 시험에 쓰는 명령들. raw는 풀어 둔 프레임 30장(약 355MB), clip은 그것을 반복해 만든 6초 HEVC */
export function benchCommands(tmp: string, id: string) {
  const raw = `${tmp}/devbench-${id}.yuv`;
  const clip = `${tmp}/devbench-${id}.mp4`;
  const size = `${BASIS.width}x${BASIS.height}`;
  const rawIn = ["-stream_loop", "-1", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", size, "-r", BASIS.fpsExpr, "-i", raw];
  return {
    files: [raw, clip],
    makeRaw: ["-hide_banner", "-loglevel", "error", "-y", "-filter_complex", `testsrc2=s=${size}:r=${BASIS.fpsExpr},format=yuv420p`, "-frames:v", "30", "-f", "rawvideo", raw],
    makeClip: ["-hide_banner", "-loglevel", "error", "-y", ...rawIn, "-t", "6", "-c:v", "hevc_videotoolbox", "-b:v", "100M", "-tag:v", "hvc1", "-prio_speed", "1", "-f", "mp4", clip],
    /** 인코더만: 풀어 둔 프레임 → HEVC 10bit, 결과는 버림 */
    enc: (k: number) => Array.from({ length: k }, () => [...HEAD, ...rawIn, "-t", "6", ...ENC, "-f", "null", "-"]),
    /** 디코더만: 푼 프레임을 GPU에 둔 채 버림 */
    dec: (k: number) => Array.from({ length: k }, () => [...HEAD, ...KEEP_ON_GPU, "-i", clip, "-an", "-map", "0:v", "-f", "null", "-"]),
  };
}

/** 이 기기의 디코더·인코더 처리량을 잰다 (20초 안팎). 시험 파일은 끝나면 지운다 */
export async function runDeviceBench(be: BenchBackend, tmp: string, id: string, now: number, onStep?: (label: string, index: number, total: number) => void): Promise<DeviceProfile> {
  const c = benchCommands(tmp, String(now));
  // 단계: 시험 영상 만들기 1 + 인코더 MAX_SPLIT + 디코더 2
  const total = 1 + MAX_SPLIT + 2;
  try {
    onStep?.(t("bench.makingClip"), 0, total);
    for (const a of [c.makeRaw, c.makeClip]) {
      const r = await be.run(a);
      if (!r.ok) throw new Error(t("bench.makeFailed", { output: r.output.slice(-200) }));
    }
    const enc: number[] = [];
    for (let k = 1; k <= MAX_SPLIT; k++) {
      onStep?.(t("bench.encoders", { count: k }), k, total);
      enc.push(await be.speed(c.enc(k)));
    }
    const dec: number[] = [];
    for (let k = 1; k <= 2; k++) {
      onStep?.(t("bench.decoders", { count: k }), MAX_SPLIT + k, total);
      dec.push(await be.speed(c.dec(k)));
    }
    return { v: PROFILE_VERSION, at: now, id, enc, dec };
  } finally {
    for (const f of c.files) await be.remove(f).catch(() => undefined);
  }
}

export interface JobCondition {
  /** 출력 화소 처리량 (가로 × 세로 × fps) */
  outPx: number;
  /** 이 원본을 디코딩만 한 속도 (배속). 없으면 프로필의 시험 영상 값으로 어림한다 */
  decode?: number;
  /** n곳에서 동시에 읽을 때의 한계 (배속). 없으면 제한 없음으로 본다 */
  readCap?: (n: number) => number | undefined;
}

/**
 * 나눠 인코딩의 실제 처리량 ÷ 인코더 n개 총량 (프로필). 프로필은 인코더만 따로 띄워 재지만, 실제로는 조각들을 ffmpeg 하나에서
 * 디코딩·색 처리와 함께 인코딩해 조금 덜 나온다 (M4 Max 4K60 맑은 날: 총량 3.45 → 내장 SSD 3.15, SD카드 3.05. 문서 11절).
 */
export const SPLIT_EFFICIENCY = 0.9;

/** n개(1~MAX_SPLIT)로 나눴을 때의 예상 처리 속도 (배속) */
export function modelSpeeds(p: DeviceProfile, c: JobCondition): Record<number, number> {
  const scale = BASIS_PX / c.outPx;
  const encN = (n: number) => p.enc[Math.min(n, p.enc.length) - 1] * scale * (n >= 2 ? SPLIT_EFFICIENCY : 1);
  const single = Math.min(c.decode ?? p.dec[0] * scale, encN(1));
  const out: Record<number, number> = {};
  for (let n = 1; n <= MAX_SPLIT; n++) out[n] = Math.min(n * single, encN(n), c.readCap?.(n) ?? Infinity);
  return out;
}

/** 프로필만으로 본 권장 동시 수 (4K 60fps 기준, 환경 점검 화면 표시용). gain: 이만큼 이상 빨라야 더 나눈다 */
export function suggestedSplit(p: DeviceProfile, gain = 0.15): number {
  const s = modelSpeeds(p, { outPx: BASIS_PX });
  let best = 1;
  for (let n = 2; n <= MAX_SPLIT; n++) if (s[n] >= s[best] * (1 + (best === 1 ? gain : 0.05))) best = n;
  return best;
}

export function describeProfile(p: DeviceProfile): string {
  const x = (v: number) => t("speed.times", { n: v.toFixed(1) });
  return t("bench.profile", { dec1: x(p.dec[0]), dec2: x(p.dec[1]), enc1: x(p.enc[0]), enc2: x(p.enc[1]), enc3: x(p.enc[2]) });
}
