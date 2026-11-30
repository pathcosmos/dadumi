import { HW_DECODE, normFilter, resolveSegments, VT_SPEED } from "./buildCommand";
import { sourceFormat, type OutputSettings, type Project, type SourceFormat } from "./project";

/** 화질 분석에 쓰는 원본의 짧은 구간 */
export interface SamplePoint {
  path: string;
  start: number;
  duration: number;
  /** 원본 규격: 실제 인코딩과 같은 필터를 쓰기 위해 */
  src?: SourceFormat;
}

export interface Evaluation {
  /** 샘플들의 평균 비트레이트 (Mbps) */
  mbps: number;
  /** 샘플들의 평균 VMAF */
  vmaf: number;
}

export interface QualityChoice {
  q: number;
  mbps: number | null;
  vmaf: number | null;
  /** target: 목표 화질 달성 / cap: 비트레이트 상한에 걸림 / floor: 상한에도 최저 품질값이 초과 */
  reason: "target" | "cap" | "floor";
  evaluations: number;
}

/** 최종 영상 타임라인에서 고르게 n군데를 골라 원본의 짧은 구간(len초)으로 환산한다 */
export function pickSamples(p: Project, n = 3, len = 3): SamplePoint[] {
  const segs = resolveSegments(p.clips);
  const total = segs.reduce((a, s) => a + (s.seg.end - s.seg.start), 0);
  const usable = segs.filter((s) => s.seg.end - s.seg.start >= 1);
  if (!usable.length) return [];
  const out: SamplePoint[] = [];
  const used = new Set<string>();
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * total;
    let acc = 0;
    for (const s of segs) {
      const l = s.seg.end - s.seg.start;
      if (t < acc + l || s === segs[segs.length - 1]) {
        const target = usable.includes(s) ? s : usable.reduce((b, c) => (Math.abs(c.seg.start - s.seg.start) < Math.abs(b.seg.start - s.seg.start) ? c : b));
        const tl = target.seg.end - target.seg.start;
        const d = Math.min(len, tl);
        const within = target === s ? Math.min(Math.max(0, t - acc), tl - d) : (tl - d) / 2;
        const clip = p.clips[target.clipIndex];
        const sp: SamplePoint = { path: clip.path, start: Math.round((target.seg.start + within) * 1000) / 1000, duration: d, src: sourceFormat(clip) };
        const key = `${sp.path}@${sp.start}`;
        if (!used.has(key)) {
          used.add(key);
          out.push(sp);
        }
        break;
      }
      acc += l;
    }
  }
  return out;
}

/** 샘플 하나를 하드웨어 품질 모드(q)로 인코딩하는 ffmpeg 인자 */
export function sampleEncodeArgs(s: SamplePoint, q: number, o: OutputSettings, outPath: string): string[] {
  return [
    "-hide_banner", "-loglevel", "error", "-y", ...HW_DECODE, "-ss", String(s.start), "-t", String(s.duration), "-i", s.path,
    "-vf", normFilter(o, s.src), "-an", "-c:v", "hevc_videotoolbox", "-q:v", String(q),
    "-profile:v", "main10", "-pix_fmt", "p010le", "-color_range", "tv", "-tag:v", "hvc1", ...VT_SPEED, outPath,
  ];
}

/** 인코딩된 샘플을 같은 구간의 원본(같은 필터 적용)과 VMAF로 비교하는 ffmpeg 인자 */
export function sampleVmafArgs(s: SamplePoint, o: OutputSettings, distPath: string, threads = 8): string[] {
  // 두 입력의 타임스탬프 단위가 달라 프레임이 어긋나지 않도록 프레임 번호 기준으로 통일한다
  const pts = `setpts=N/(${o.fps})/TB`;
  return [
    "-hide_banner", "-i", distPath, ...HW_DECODE, "-ss", String(s.start), "-t", String(s.duration), "-i", s.path,
    "-lavfi", `[0:v]${pts},format=yuv420p[d];[1:v]${normFilter(o, s.src)},${pts},format=yuv420p[r];[d][r]libvmaf=n_threads=${threads}:n_subsample=3`,
    "-f", "null", "-",
  ];
}

export function parseVmaf(output: string): number | null {
  const m = /VMAF score:\s*([\d.]+)/.exec(output);
  return m ? Number(m[1]) : null;
}

/**
 * 품질값(q)을 이분 탐색해, 목표 VMAF를 만족하는 가장 낮은(= 가장 작은 용량) 값을 고른다.
 * 비트레이트가 상한을 넘는 값은 제외한다. q가 높을수록 화질과 비트레이트가 모두 커진다고 가정한다.
 */
export async function searchQuality(args: {
  evaluate: (q: number) => Promise<Evaluation>;
  targetVmaf: number;
  capMbps: number;
  lo?: number;
  hi?: number;
}): Promise<QualityChoice> {
  let lo = args.lo ?? 36;
  const floor = lo;
  let hi = args.hi ?? 68;
  let best: { q: number; ev: Evaluation } | null = null;
  let lastOk: { q: number; ev: Evaluation } | null = null; // 상한 안에 들어온 가장 높은 q
  let count = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const ev = await args.evaluate(mid);
    count++;
    if (ev.mbps > args.capMbps) {
      hi = mid - 1;
    } else {
      if (!lastOk || mid > lastOk.q) lastOk = { q: mid, ev };
      if (ev.vmaf >= args.targetVmaf) {
        best = { q: mid, ev };
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
  }
  if (best) return { q: best.q, mbps: best.ev.mbps, vmaf: best.ev.vmaf, reason: "target", evaluations: count };
  if (lastOk) return { q: lastOk.q, mbps: lastOk.ev.mbps, vmaf: lastOk.ev.vmaf, reason: "cap", evaluations: count };
  return { q: floor, mbps: null, vmaf: null, reason: "floor", evaluations: count };
}
