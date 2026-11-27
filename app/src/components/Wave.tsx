import { memo, useMemo } from "react";

/** 곡 전체에서 조용한 쪽(하위 5%)과 가장 큰 값: 파형 높이를 곡마다 이 범위로 펼쳐 크고 작은 부분이 잘 갈리게 한다 */
export function waveRange(peaks: Uint8Array): { lo: number; hi: number } {
  const v = Array.from(peaks).filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return { lo: 0, hi: 255 };
  const hi = v[v.length - 1];
  const lo = Math.min(v[Math.floor(v.length * 0.05)], hi - 24);
  return { lo: Math.max(0, lo), hi };
}

/**
 * 소리 파형 한 조각: 곡의 [from, from+len)초 구간을 위아래로 대칭인 채운 모양으로 그린다.
 * peaks는 곡 전체를 같은 간격으로 나눈 소리 크기(dB 눈금 0~255), dur는 곡 길이(초).
 */
export const Wave = memo(function Wave({ peaks, dur, from, len, bars = 600 }: { peaks: Uint8Array; dur: number; from: number; len: number; bars?: number }) {
  const range = useMemo(() => waveRange(peaks), [peaks]);
  if (!peaks.length || dur <= 0 || len <= 0) return null;
  const per = peaks.length / dur;
  const top: string[] = [];
  const bottom: string[] = [];
  for (let x = 0; x <= bars; x++) {
    const a = Math.floor((from + (len * x) / bars) * per);
    const b = Math.max(a + 1, Math.floor((from + (len * (x + 1)) / bars) * per));
    let m = 0;
    for (let i = a; i < b && i < peaks.length; i++) if (peaks[i] > m) m = peaks[i];
    // 소리가 있으면 최소 8%, 곡에서 가장 큰 곳이 꽉 차게
    const t = m <= 0 ? 0 : 0.08 + 0.92 * Math.min(1, Math.max(0, (m - range.lo) / Math.max(1, range.hi - range.lo)));
    const h = t * 46;
    top.push(`${x} ${(50 - h).toFixed(1)}`);
    bottom.push(`${x} ${(50 + h).toFixed(1)}`);
  }
  const d = `M${top.join("L")}L${bottom.reverse().join("L")}Z`;
  return (
    <svg className="wave" viewBox={`0 0 ${bars} 100`} preserveAspectRatio="none" aria-hidden>
      <path d={d} />
    </svg>
  );
});
