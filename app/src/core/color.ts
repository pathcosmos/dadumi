/**
 * 색 보정: 자동 프라이머리 보정처럼 파일(클립)마다 한 번 분석해 고정 보정값을 쓴다. 컴파운드는 하나의 값.
 * 프레임마다 바뀌는 normalize와 달리 깜빡임이 없고, 강도로 효과를 조절한다.
 * 통계는 출력과 같은 리미티드 레인지로 측정하고 0~1로 정규화한 값이다.
 */
export interface ColorStats {
  /** 밝기 하위 10% 지점 (0~1) */
  lo: number;
  /** 밝기 상위 10% 지점 (0~1) */
  hi: number;
  /** 평균 밝기 (0~1) */
  avg: number;
  /** 평균 채도 (signalstats SATAVG, 8bit 기준) */
  sat: number;
  /** 화면 위쪽 1/3의 파란 하늘 정도 0~1 (예전 분석 결과에는 없음) */
  sky?: number;
}

export interface ColorParams {
  contrast: number;
  brightness: number;
  saturation: number;
}

/**
 * 목표값: 예전 시제품에서 자연스러웠던 범위(풀레인지 40/205/125, 채도 28)를
 * 출력과 같은 리미티드 레인지(16~235, 채도 ×224/255) 값/255로 옮긴 것
 */
export const TARGET = { lo: 50 / 255, hi: 192 / 255, avg: 123 / 255, sat: 24.6 };
/** 과보정 방지 한계 */
export const LIMITS = { contrast: [0.9, 1.3], brightness: [-0.08, 0.08], saturation: [0.9, 1.2] } as const;

const clamp = (x: number, [a, b]: readonly [number, number]) => Math.min(b, Math.max(a, x));
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** 여러 샘플의 통계 → 대표값(중앙값). 장면 하나가 튀어도 흔들리지 않게 */
export function summarize(samples: ColorStats[]): ColorStats | null {
  if (!samples.length) return null;
  const med = (k: "lo" | "hi" | "avg" | "sat") => {
    const a = samples.map((s) => s[k]).sort((x, y) => x - y);
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  const skies = samples.map((s) => s.sky).filter((x): x is number => typeof x === "number").sort((x, y) => x - y);
  const m = Math.floor(skies.length / 2);
  const sky = skies.length ? (skies.length % 2 ? skies[m] : (skies[m - 1] + skies[m]) / 2) : undefined;
  return { lo: med("lo"), hi: med("hi"), avg: med("avg"), sat: med("sat"), ...(sky !== undefined ? { sky } : {}) };
}

/** 여러 통계를 가중 평균 (컴파운드: 구성 파일을 사용 길이만큼 반영해 보정 값 하나로) */
export function combineStats(parts: { stats: ColorStats; weight: number }[]): ColorStats | null {
  const ps = parts.filter((p) => p.weight > 0);
  const w = ps.reduce((a, p) => a + p.weight, 0);
  if (!w) return null;
  const avg = (k: "lo" | "hi" | "avg" | "sat") => ps.reduce((a, p) => a + p.stats[k] * p.weight, 0) / w;
  // 하늘 정도는 모든 구성원에 있을 때만 (없으면 맑은 날 자동 선택을 하지 않음)
  const sky = ps.every((p) => typeof p.stats.sky === "number") ? ps.reduce((a, p) => a + p.stats.sky! * p.weight, 0) / w : undefined;
  return { lo: avg("lo"), hi: avg("hi"), avg: avg("avg"), sat: avg("sat"), ...(sky !== undefined ? { sky } : {}) };
}

type Colorable = { compound?: string; duration: number; segments: { start: number; end: number }[] };

/**
 * 항목별로 보정에 쓸 통계: 일반 파일은 그 파일 통계, 컴파운드 구성원은 컴파운드 전체의 가중 평균(모두 같은 값).
 * 분석이 아직 안 된 구성원은 빼고 계산한다.
 */
export function unitStats<T extends Colorable>(items: T[], statsOf: (c: T) => ColorStats | undefined): (c: T) => ColorStats | undefined {
  const used = (c: T) => (c.segments.length ? c.segments.reduce((a, s) => a + s.end - s.start, 0) : c.duration);
  const byCompound = new Map<string, ColorStats | null>();
  for (const c of items) {
    if (!c.compound || byCompound.has(c.compound)) continue;
    const parts = items.filter((x) => x.compound === c.compound).flatMap((x) => {
      const st = statsOf(x);
      return st ? [{ stats: st, weight: used(x) }] : [];
    });
    byCompound.set(c.compound, combineStats(parts));
  }
  return (c) => (c.compound ? byCompound.get(c.compound) ?? undefined : statsOf(c));
}

/** 스타일별 성격: 보정 한계와 목표를 바꾼다 (강도 슬라이더는 '얼마나', 스타일은 '어떤 성격으로') */
export interface StyleOpts {
  contrast: readonly [number, number];
  brightness: readonly [number, number];
  saturation: readonly [number, number];
  /** 목표 채도 배율 (선명하게는 더 높게) */
  satTarget: number;
}

export type ColorStyle = "auto" | "natural" | "standard" | "vivid" | "clear" | "night";
export type ConcreteStyle = Exclude<ColorStyle, "auto">;
/** 파일별 지정: 스타일 하나 또는 "none"(이 파일은 보정 없음). 지정이 없으면 프로젝트 설정을 따른다 */
export type ClipColorStyle = ColorStyle | "none";

export const STYLE_OPTS: Record<ConcreteStyle, StyleOpts> = {
  natural: { contrast: [0.95, 1.12], brightness: [-0.04, 0.04], saturation: [0.95, 1.1], satTarget: 1 },
  standard: { contrast: LIMITS.contrast, brightness: LIMITS.brightness, saturation: LIMITS.saturation, satTarget: 1 },
  vivid: { contrast: [0.9, 1.38], brightness: [-0.08, 0.08], saturation: [0.9, 1.35], satTarget: 1.2 },
  // 맑은 날: 대비·채도를 조금 더 올리고(밝기는 거의 그대로), 아래 clearExtra로 파란 하늘을 따로 강조
  clear: { contrast: [0.95, 1.3], brightness: [-0.06, 0.04], saturation: [0.95, 1.25], satTarget: 1.12 },
  // 야간: 밝기를 올리지 않아 노이즈가 커지지 않게, 대비·채도도 조금만
  night: { contrast: [0.95, 1.15], brightness: [-0.05, 0], saturation: [0.95, 1.1], satTarget: 1 },
};

export const COLOR_STYLES: { id: ColorStyle; label: string; desc: string }[] = [
  { id: "auto", label: "추천 (자동)", desc: "클립마다 자동으로 고릅니다: 어두우면 야간, 파란 하늘이 보이면 맑은 날, 나머지는 표준" },
  { id: "natural", label: "자연스럽게", desc: "원본 느낌을 살리고 조금만 다듬기" },
  { id: "standard", label: "표준", desc: "밋밋한 영상의 대비·채도를 적당히 살리기" },
  { id: "vivid", label: "선명하게", desc: "대비와 채도를 더 강하게 (하늘·숲이 진해짐)" },
  { id: "clear", label: "맑은 날", desc: "파란 하늘을 더 깊고 진하게, 다른 색도 생기 있게 (맑은 낮 영상용)" },
  { id: "night", label: "야간", desc: "밝기를 올리지 않아 노이즈를 억제, 대비·채도만 살짝" },
];

/** 평균 밝기가 이 값보다 낮으면 야간으로 본다 (리미티드 레인지 값/255) */
export const NIGHT_AVG = 0.24;
export const isNight = (st: ColorStats) => st.avg < NIGHT_AVG;

/** 하늘 정도가 이 값 이상이면 맑은 날로 본다 (위쪽 1/3이 뚜렷하게 파랄 때) */
export const CLEAR_SKY = 0.5;
export const isClear = (st: ColorStats) => !isNight(st) && (st.sky ?? 0) >= CLEAR_SKY;

/** 추천(자동)을 실제 스타일로 */
export const resolveStyle = (style: ColorStyle, st: ColorStats): ConcreteStyle =>
  style === "auto" ? (isNight(st) ? "night" : isClear(st) ? "clear" : "standard") : style;

/** 통계 + 강도(0~1) + 스타일 → eq 필터 값. 강도 0이면 보정 없음(1,0,1) */
export function colorParams(st: ColorStats, strength: number, style: ColorStyle = "standard"): ColorParams {
  const o = STYLE_OPTS[resolveStyle(style, st)];
  const k = Math.min(1, Math.max(0, strength));
  const span = Math.max(0.05, st.hi - st.lo);
  const c = clamp((TARGET.hi - TARGET.lo) / span, o.contrast);
  // 대비는 0.5를 중심으로 늘린다 (ffmpeg eq와 같은 방식, colorFilter 참고) → 늘린 뒤 평균이 목표 밝기에 오도록 밝기를 맞춘다
  const meanAfter = (st.avg - 0.5) * c + 0.5;
  const b = clamp(TARGET.avg - meanAfter, o.brightness);
  const s = clamp((TARGET.sat * o.satTarget) / Math.max(1, st.sat), o.saturation);
  return { contrast: r3(1 + (c - 1) * k), brightness: r3(b * k), saturation: r3(1 + (s - 1) * k) };
}

export const isIdentity = (p: ColorParams) => Math.abs(p.contrast - 1) < 1e-3 && Math.abs(p.brightness) < 1e-3 && Math.abs(p.saturation - 1) < 1e-3;

/**
 * 대비·밝기·채도 보정 필터.
 * ffmpeg의 eq 필터는 GPL 코드라 배포용 LGPL ffmpeg에는 없다. 그래서 eq가 쓰는 정수 계산(vf_eq.h process_c,
 * 값은 float로 저장)을 LGPL인 lutyuv로 그대로 옮겼다. 같은 값이면 eq와 비트 단위로 같은 결과가 나온다.
 * 대비·밝기는 휘도(y)에, 채도는 색차(u, v)에 "대비"로 적용된다(eq와 같음). 변화가 없는 성분은 생략.
 */
export function colorFilter(p: ColorParams): string {
  const term = (gain: number, bright: number) => {
    const g = Math.trunc(Math.fround(gain) * 4096);
    const b = Math.trunc((Math.trunc(100 * Math.fround(bright) + 100) * 511) / 200) - 128 - Math.trunc(g / 32);
    return `trunc(val*${g}/4096)${b < 0 ? "" : "+"}${b}`;
  };
  const parts: string[] = [];
  if (p.contrast !== 1 || p.brightness !== 0) parts.push(`y=${term(p.contrast, p.brightness)}`);
  if (p.saturation !== 1) parts.push(`u=${term(p.saturation, 0)}`, `v=${term(p.saturation, 0)}`);
  return parts.length ? `lutyuv=${parts.join(":")}` : "null";
}

/**
 * 맑은 날 스타일의 추가 보정 계수. 처음 만든 방식(RGB로 바꿔 huesaturation c+b + vibrance)의 결과를
 * 실제 주행 영상 픽셀로 맞춘 값이다 (docs/encode-optimization-plan.md 7절). 각도는 UV 평면의 색상각(도).
 */
export const CLEAR = {
  /** 전체 채도 올림 (vibrance에 해당) */
  V: 0.225,
  /** 파랑·하늘색 추가 채도: 중심 색상각, 좁기(지수), 크기 */
  blueAt: -36.743,
  blueP: 2.016,
  B: 0.095,
  /** 하늘을 조금 어둡게: 채도에 비례(D, 채도 100일 때 밝기 레벨), 밝을수록 더(E) */
  D: 10.588,
  E: 0.778,
  /** 진한 하늘의 색조 회전(도): 중심 색상각, 좁기, 채도 r1~r2에서 서서히 적용 */
  H: -9.397,
  rotAt: -50.716,
  rotP: 24,
  r1: 22.625,
  r2: 49.844,
};

/**
 * 맑은 날 스타일의 추가 보정: 파랑·하늘색 채도를 올리고 조금 어둡게(깊은 하늘), 나머지 색도 조금 더 생기 있게.
 * YUV 그대로 처리한다: 색차(U,V) 평면에만 2D 조회표(lut2)를 적용하고, 밝기는 색차에서 만든 마스크로 줄인다.
 * 색차 평면은 화소 수가 1/4이고 RGB 변환이 없어, 처음 방식보다 CPU를 1/3 이하로 쓴다 (화면 차이 PSNR 46dB 안팎).
 * 강도(0~1)에 비례. 입력은 yuv420p 8bit여야 한다. tag는 필터 그래프 안에서 겹치지 않는 라벨 접두사.
 */
export function clearExtra(strength: number, tag = "c"): string | null {
  const k = Math.min(1, Math.max(0, strength));
  if (k < 1e-3) return null;
  const n = (x: number) => String(Number(x.toPrecision(5)));
  const rad = (d: number) => (d * Math.PI) / 180;
  const C = CLEAR;
  // x = U, y = V (0~255). 색상각 a에 가까울수록 1: cos(각도 차)
  const r = "hypot(x-128,y-128)";
  const near = (a: number, p: number) => `pow(max(0,((x-128)*${n(Math.cos(rad(a)))}+(y-128)*${n(Math.sin(rad(a)))})/max(1,${r})),${n(p)})`;
  const blue = near(C.blueAt, C.blueP);
  const gain = `(1+${n(k * C.V)}+${n(k * C.B)}*${blue})`;
  const phi = `(${n(rad(k * C.H))}*${near(C.rotAt, C.rotP)}*clip((${r}-${n(C.r1)})/${n(C.r2 - C.r1)},0,1))`;
  const L = (s: string) => `[${tag}${s}]`;
  return (
    `extractplanes=y+u+v${L("y")}${L("u")}${L("v")};` +
    `${L("u")}split=3${L("u1")}${L("u2")}${L("u3")};${L("v")}split=3${L("v1")}${L("v2")}${L("v3")};` +
    `${L("u1")}${L("v1")}lut2=c0='clip(128+${gain}*((x-128)*cos(${phi})-(y-128)*sin(${phi})),16,240)'${L("un")};` +
    `${L("u2")}${L("v2")}lut2=c0='clip(128+${gain}*((x-128)*sin(${phi})+(y-128)*cos(${phi})),16,240)'${L("vn")};` +
    // 밝기 마스크: 색차 해상도에서 만들고(값은 8배로 저장) 원래 크기로 키워 밝기에서 뺀다
    `${L("u3")}${L("v3")}lut2=c0='clip(8*${n(k * C.D)}*${blue}*${r}/100,0,255)',scale=iw*2:ih*2:flags=bilinear${L("m")};` +
    `${L("y")}${L("m")}lut2=c0='clip(x-y/8*(1+${n(C.E)}*(x-128)/128),16,235)'${L("yn")};` +
    `${L("yn")}${L("un")}${L("vn")}mergeplanes=0x001020:yuv420p`
  );
}

/**
 * 통계 + 강도 + 스타일 → 이 클립에 쓸 ffmpeg 필터 전체 (보정 없음이면 null). 인코딩과 비교 창이 같은 것을 쓴다.
 * 한 필터 그래프에 여러 번 넣을 때는 tag를 다르게 준다 (맑은 날 필터의 내부 라벨이 겹치지 않게).
 */
export function styleFilter(st: ColorStats, strength: number, style: ColorStyle, tag = "c"): string | null {
  const p = colorParams(st, strength, style);
  const parts = [isIdentity(p) ? null : colorFilter(p), resolveStyle(style, st) === "clear" ? clearExtra(strength, tag) : null].filter(Boolean);
  return parts.length ? parts.join(",") : null;
}

/** 미리보기용 CSS 필터 근사 (영상 재생 화면에서 보정 느낌을 보여 주기 위한 것, 인코딩 결과와 완전히 같지는 않음) */
export const cssFilter = (p: ColorParams, extraSat = 1) =>
  `contrast(${p.contrast}) brightness(${r3(1 + p.brightness * 2)}) saturate(${r3(p.saturation * extraSat)})`;
/** 스타일까지 반영한 미리보기 (맑은 날은 색만 골라 올릴 수 없어 전체 채도를 조금 더 올려 근사) */
export const cssPreview = (st: ColorStats, strength: number, style: ColorStyle) =>
  cssFilter(colorParams(st, strength, style), resolveStyle(style, st) === "clear" ? 1 + 0.15 * Math.min(1, Math.max(0, strength)) : 1);

/**
 * 필터 그래프 안에 파일 경로를 넣을 때의 이스케이프 (lut3d=file=...).
 * ffmpeg는 두 단계로 해석한다: ① 필터 옵션 값(\ ' : 이 특수) ② 필터 그래프(\ ' [ ] , ; 가 특수).
 * 안쪽 단계부터 백슬래시로 이스케이프한다.
 */
export function escapeFilterPath(p: string): string {
  const level1 = p.replace(/[\\':]/g, (m) => `\\${m}`);
  return level1.replace(/[\\'[\],;]/g, (m) => `\\${m}`);
}

/** 화면 표시용 요약: "대비 +12% · 밝기 +2 · 채도 +8%" */
export function describe(p: ColorParams): string {
  if (isIdentity(p)) return "보정 거의 없음";
  const pct = (x: number) => `${x >= 1 ? "+" : ""}${Math.round((x - 1) * 100)}%`;
  return `대비 ${pct(p.contrast)} · 밝기 ${p.brightness >= 0 ? "+" : ""}${Math.round(p.brightness * 100)} · 채도 ${pct(p.saturation)}`;
}
