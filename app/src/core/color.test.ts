import { describe as d, expect, it } from "vitest";
import { colorParams, combineStats, cssFilter, describe, colorFilter, escapeFilterPath, isIdentity, isNight, LIMITS, resolveStyle, styleFilter, summarize, TARGET } from "./color";

d("색 보정 값 계산", () => {
  it("중앙값으로 대표값 (튀는 장면 하나에 흔들리지 않음)", () => {
    const s = summarize([
      { lo: 0.2, hi: 0.7, avg: 0.45, sat: 20 },
      { lo: 0.21, hi: 0.72, avg: 0.46, sat: 22 },
      { lo: 0.0, hi: 1.0, avg: 0.9, sat: 80 }, // 튀는 장면
    ])!;
    expect(s).toEqual({ lo: 0.2, hi: 0.72, avg: 0.46, sat: 22 });
    expect(summarize([])).toBeNull();
  });
  it("밋밋한 영상은 대비와 채도를 올린다 (한계 안에서)", () => {
    const p = colorParams({ lo: 0.25, hi: 0.65, avg: 0.45, sat: 15 }, 1);
    expect(p.contrast).toBe(LIMITS.contrast[1]); // 너무 밋밋해도 1.3까지만
    expect(p.saturation).toBe(LIMITS.saturation[1]);
    expect(p.brightness).toBeGreaterThan(0);
  });
  it("이미 목표 범위면 거의 보정하지 않는다", () => {
    const p = colorParams({ lo: TARGET.lo, hi: TARGET.hi, avg: TARGET.avg, sat: TARGET.sat }, 1);
    expect(isIdentity(p)).toBe(true);
  });
  it("강도: 0이면 보정 없음, 0.5면 절반", () => {
    const st = { lo: 0.25, hi: 0.65, avg: 0.45, sat: 15 };
    expect(isIdentity(colorParams(st, 0))).toBe(true);
    const full = colorParams(st, 1);
    const half = colorParams(st, 0.5);
    expect(half.contrast).toBeCloseTo(1 + (full.contrast - 1) / 2, 2);
  });
  it("필터 문자열, 미리보기 CSS, 요약", () => {
    const p = { contrast: 1.12, brightness: 0.02, saturation: 1.08 };
    expect(colorFilter(p)).toBe("lutyuv=y=trunc(val*4587/4096)-13:u=trunc(val*4423/4096)-11:v=trunc(val*4423/4096)-11");
    // ffmpeg eq와 같은 정수 계산 (eq=contrast=1.12:brightness=0.02:saturation=1.08 과 비트 단위로 같음을 실제 영상으로 확인)
    expect(colorFilter({ contrast: 0.9, brightness: -0.03, saturation: 0.8 })).toBe("lutyuv=y=trunc(val*3686/4096)+4:u=trunc(val*3276/4096)+25:v=trunc(val*3276/4096)+25");
    expect(colorFilter({ contrast: 1.05, brightness: 0, saturation: 1 })).toBe("lutyuv=y=trunc(val*4300/4096)-7");
    expect(colorFilter({ contrast: 1, brightness: 0, saturation: 1 })).toBe("null");
    expect(cssFilter(p)).toBe("contrast(1.12) brightness(1.04) saturate(1.08)");
    expect(describe(p)).toBe("대비 +12% · 밝기 +2 · 채도 +8%");
  });
  it("LUT 경로 이스케이프 (공백은 그대로, 콜론·작은따옴표·대괄호는 두 단계 이스케이프)", () => {
    expect(escapeFilterPath("/a b/c.cube")).toBe("/a b/c.cube");
    expect(escapeFilterPath("/x:y/a.cube")).toBe(String.raw`/x\\:y/a.cube`);
    expect(escapeFilterPath("/x:y/it's[1].cube")).toBe(String.raw`/x\\:y/it\\\'s\[1\].cube`);
  });

  it("스타일: 같은 영상이라도 자연스럽게 < 표준 < 선명하게", () => {
    const st = { lo: 0.25, hi: 0.6, avg: 0.45, sat: 15 };
    const [n, s, v] = (["natural", "standard", "vivid"] as const).map((x) => colorParams(st, 1, x));
    expect(n.contrast).toBeLessThan(s.contrast);
    expect(s.contrast).toBeLessThan(v.contrast);
    expect(n.saturation).toBeLessThan(s.saturation);
    expect(s.saturation).toBeLessThan(v.saturation);
  });
  it("야간: 어두운 영상도 밝기를 올리지 않는다, 추천은 어두우면 야간", () => {
    const dark = { lo: 0.07, hi: 0.4, avg: 0.13, sat: 10 };
    expect(colorParams(dark, 1, "night").brightness).toBeLessThanOrEqual(0);
    expect(colorParams(dark, 1, "standard").brightness).toBeGreaterThan(0);
    expect(isNight(dark)).toBe(true);
    expect(resolveStyle("auto", dark)).toBe("night");
    expect(resolveStyle("auto", { lo: 0.2, hi: 0.7, avg: 0.47, sat: 20 })).toBe("standard");
    expect(colorParams(dark, 1, "auto")).toEqual(colorParams(dark, 1, "night"));
  });
});


d("맑은 날 스타일", () => {
  const day = { lo: 0.17, hi: 0.73, avg: 0.43, sat: 18.7 };
  it("하늘이 뚜렷하면 추천이 맑은 날, 아니면 표준, 어두우면 야간 (하늘 정보가 없으면 맑은 날을 고르지 않음)", () => {
    expect(resolveStyle("auto", { ...day, sky: 0.9 })).toBe("clear");
    expect(resolveStyle("auto", { ...day, sky: 0.3 })).toBe("standard");
    expect(resolveStyle("auto", day)).toBe("standard");
    expect(resolveStyle("auto", { ...day, avg: 0.13, sky: 0.9 })).toBe("night");
  });
  it("맑은 날 필터: 기본 보정 뒤에 색차 평면 조회표(lut2)와 밝기 마스크, RGB 변환 없음, 강도에 비례", () => {
    const f = styleFilter({ ...day, sky: 0.9 }, 1, "auto")!;
    expect(f.startsWith("lutyuv=")).toBe(true);
    expect(f).toContain(",extractplanes=y+u+v[cy][cu][cv];");
    expect(f.endsWith("[cyn][cun][cvn]mergeplanes=0x001020:yuv420p")).toBe(true);
    expect(f).not.toMatch(/gbrp|huesaturation|vibrance/);
    expect(f.match(/lut2=/g)).toHaveLength(4); // U, V, 밝기 마스크, 밝기
    expect(f).toContain("(1+0.225+0.095*"); // 강도 1: 전체 채도 +22.5%, 파랑 추가 +9.5%
    expect(styleFilter({ ...day, sky: 0.9 }, 0.5, "clear")).toContain("(1+0.1125+0.0475*");
    expect(styleFilter({ ...day, sky: 0.9 }, 0, "clear")).toBeNull();
    expect(styleFilter(day, 1, "standard")).not.toContain("lut2");
    // 한 그래프에 여러 번 쓸 때 라벨이 겹치지 않게
    expect(styleFilter({ ...day, sky: 0.9 }, 1, "clear", "c7")).toContain("[c7y][c7u][c7v]");
  });
  it("하늘 정도는 중앙값, 컴파운드는 구성원 모두 있을 때만 가중 평균", () => {
    expect(summarize([{ ...day, sky: 0.2 }, { ...day, sky: 0.9 }, { ...day, sky: 1 }])!.sky).toBe(0.9);
    expect(summarize([day])!.sky).toBeUndefined();
    expect(combineStats([{ stats: { ...day, sky: 1 }, weight: 3 }, { stats: { ...day, sky: 0 }, weight: 1 }])!.sky).toBe(0.75);
    expect(combineStats([{ stats: { ...day, sky: 1 }, weight: 3 }, { stats: day, weight: 1 }])!.sky).toBeUndefined();
  });
});
