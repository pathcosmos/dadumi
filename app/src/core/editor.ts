import { sourceFormat, type ClipRef, type ColorMode, type MusicRef, type OutputSettings, type Project, type Segment, type SourceFormat, type VideoCodec } from "./project";

export { sourceFormat };
import type { ClipColorStyle, ColorStats } from "./color";
import { nsT } from "../i18n";

const tr = nsT("editor");

/** 편집 화면 상태. Project로 변환되기 전의 UI용 모델. */
export interface EditorClip extends SourceFormat {
  id: string;
  path: string;
  name: string;
  duration: number;
  fps?: number;
  /** ffprobe r_frame_rate 원문 (예: "60000/1001") */
  fpsExpr?: string;
  /** 원본에 소리가 있는지 (파일을 넣을 때 확인) */
  hasAudio?: boolean;
  /** 색 분석 결과 (파일을 넣을 때 백그라운드로 측정) */
  colorStats?: ColorStats;
  /** 파일별 색 스타일 지정 (없으면 프로젝트 설정). 컴파운드에 속하면 컴파운드의 스타일(구성원 모두 같은 값) */
  colorStyle?: ClipColorStyle;
  /**
   * 컴파운드 id. 같은 id를 가진 항목들은 목록에서 바로 이어져 있고(만들 때 보장) 하나의 클립처럼 다룬다:
   * 왼쪽 목록 한 줄, 색 보정 값 하나. 파일의 일부만 들어가면 그 파일은 항목 여러 개(같은 경로, 다른 id)로 나뉜다.
   */
  compound?: string;
  /** 남길 구간(시작 순 정렬, 겹치지 않음). 비어 있으면 클립 전체 사용 */
  segments: Segment[];
}

export type Clips = EditorClip[];

/**
 * 결과 방식: join = 타임라인 전체를 영상 1편으로 (색 스타일은 프로젝트 설정 하나),
 * each = 클립(파일 또는 컴파운드)마다 영상 1편 (클립별 색 스타일과 추천).
 */
export type OutputMode = "join" | "each";

export const MIN_SEGMENT = 0.1;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export const basename = (p: string) => p.split(/[\\/]/).pop() ?? p;

/** 파일을 넣거나 다시 연결할 때 ffprobe로 얻는 정보 */
export type ClipInfo = { path: string; duration: number; fps?: number; fpsExpr?: string; hasAudio?: boolean } & SourceFormat;

export function addClip(
  clips: Clips,
  info: ClipInfo,
  id: string,
): Clips {
  if (clips.some((c) => c.path === info.path)) return clips; // 같은 파일 중복 방지
  return [...clips, { id, name: basename(info.path), segments: [], ...info }];
}

export const removeClip = (clips: Clips, id: string): Clips => clips.filter((c) => c.id !== id);

/** 항목을 앞/뒤로 옮긴다. 컴파운드에 속한 항목이면 컴파운드 전체를 하나로 보고 옮긴다 (구성원이 떨어지지 않게) */
export function moveClip(clips: Clips, id: string, dir: -1 | 1): Clips {
  const i = clips.findIndex((c) => c.id === id);
  if (i < 0) return clips;
  // 이어진 같은 컴파운드 범위 [lo, hi]
  const span = (at: number): [number, number] => {
    const cid = clips[at].compound;
    if (!cid) return [at, at];
    let lo = at;
    let hi = at;
    while (lo > 0 && clips[lo - 1].compound === cid) lo--;
    while (hi < clips.length - 1 && clips[hi + 1].compound === cid) hi++;
    return [lo, hi];
  };
  const [lo, hi] = span(i);
  if (dir < 0 ? lo === 0 : hi === clips.length - 1) return clips;
  const [olo, ohi] = dir < 0 ? span(lo - 1) : span(hi + 1);
  const mine = clips.slice(lo, hi + 1);
  const other = clips.slice(olo, ohi + 1);
  const from = Math.min(lo, olo);
  const to = Math.max(hi, ohi);
  return [...clips.slice(0, from), ...(dir < 0 ? [...mine, ...other] : [...other, ...mine]), ...clips.slice(to + 1)];
}

/** 구간 추가: 범위를 클립 길이로 제한하고, 겹치거나 맞닿은 구간은 합친다. 너무 짧으면 무시. */
export function addSegment(clips: Clips, id: string, start: number, end: number): Clips {
  return clips.map((c) => {
    if (c.id !== id) return c;
    let s = Math.max(0, Math.min(start, end));
    let e = Math.min(c.duration, Math.max(start, end));
    if (e - s < MIN_SEGMENT) return c;
    const rest: Segment[] = [];
    for (const x of c.segments) {
      if (x.end < s - 1e-3 || x.start > e + 1e-3) rest.push(x);
      else {
        s = Math.min(s, x.start);
        e = Math.max(e, x.end);
      }
    }
    rest.push({ start: r3(s), end: r3(e) });
    return { ...c, segments: rest.sort((a, b) => a.start - b.start) };
  });
}

/** 구간 경계 수정: 기존 구간을 새 범위로 바꾼다. 다른 구간과 겹치면 합치고, 너무 짧아지면 바꾸지 않는다. */
export function updateSegment(clips: Clips, id: string, index: number, start: number, end: number): Clips {
  const c = clips.find((x) => x.id === id);
  if (!c || !c.segments[index]) return clips;
  const s = Math.max(0, Math.min(start, end));
  const e = Math.min(c.duration, Math.max(start, end));
  if (e - s < MIN_SEGMENT) return clips;
  return addSegment(removeSegment(clips, id, index), id, s, e);
}

/**
 * 원본 다시 연결: 경로와 메타데이터만 바꾸고 구간은 유지한다.
 * 새 파일이 더 짧으면 범위를 벗어난 구간은 잘라내거나 버린다.
 */
export function relinkClip(
  clips: Clips,
  id: string,
  info: ClipInfo,
): Clips {
  const target = clips.find((c) => c.id === id)?.path;
  // 같은 파일이 컴파운드 경계로 여러 항목에 나뉘어 있으면 모두 다시 연결
  return clips.map((c) => {
    if (c.path !== target) return c;
    const segments = c.segments
      .filter((x) => x.start < info.duration - MIN_SEGMENT)
      .map((x) => ({ start: x.start, end: Math.min(x.end, r3(info.duration)) }));
    // 예전 파일의 규격이 남지 않게 (새 파일에서 확인 못 한 값은 비워 두어 scale/pad를 건너뛰지 않는다)
    const { width: _w, height: _h, colorRange: _r, sar: _s, rotation: _o, ...rest } = c;
    return { ...rest, ...info, name: basename(info.path), segments };
  });
}

/** 파일별 색 스타일 지정 (undefined면 지정 해제 → 프로젝트 설정 따름). 컴파운드 항목이면 컴파운드 전체에 */
export function setClipStyle(clips: Clips, id: string, style: ClipColorStyle | undefined): Clips {
  const c = clips.find((x) => x.id === id);
  if (!c) return clips;
  const hit = (x: EditorClip) => (c.compound ? x.compound === c.compound : x.id === id);
  if (clips.every((x) => !hit(x) || x.colorStyle === style)) return clips;
  return clips.map((x) => {
    if (!hit(x)) return x;
    const { colorStyle: _old, ...rest } = x;
    return style ? { ...rest, colorStyle: style } : rest;
  });
}

export const removeSegment = (clips: Clips, id: string, index: number): Clips =>
  clips.map((c) => (c.id === id ? { ...c, segments: c.segments.filter((_, i) => i !== index) } : c));

export const clearSegments = (clips: Clips, id: string): Clips =>
  clips.map((c) => (c.id === id ? { ...c, segments: [] } : c));

/** 타임라인 막대: 최종 영상에서의 순서와 위치 */
export interface Block {
  clipId: string;
  /** null이면 클립 전체 */
  segIndex: number | null;
  start: number;
  end: number;
  offset: number;
  length: number;
}

export function timeline(clips: Clips): { blocks: Block[]; total: number } {
  const blocks: Block[] = [];
  let offset = 0;
  for (const c of clips) {
    const segs = c.segments.length ? c.segments : [{ start: 0, end: c.duration }];
    segs.forEach((s, i) => {
      const length = s.end - s.start;
      blocks.push({ clipId: c.id, segIndex: c.segments.length ? i : null, start: s.start, end: s.end, offset, length });
      offset += length;
    });
  }
  return { blocks, total: offset };
}

export function toProject(clips: Clips, music: MusicRef[], output: OutputSettings): Project {
  const refs: ClipRef[] = clips.map((c) => ({
    path: c.path,
    duration: c.duration,
    segments: c.segments,
    ...(c.colorStats ? { colorStats: c.colorStats } : {}),
    ...(c.colorStyle ? { colorStyle: c.colorStyle } : {}),
    ...(c.compound ? { compound: c.compound } : {}),
    ...(c.hasAudio !== undefined ? { hasAudio: c.hasAudio } : {}),
    ...sourceFormat(c),
  }));
  return { clips: refs, music, output };
}

export function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(2).padStart(5, "0")}`;
}

/**
 * 사람이(또는 에이전트가) 입력한 시각을 초로: "83.5", "1:23.5", "0:01:23.50". 소수점은 쉼표도 받는다.
 * 읽을 수 없으면 null
 */
export function parseTime(text: string): number | null {
  const parts = text.trim().replace(/,/g, ".").split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d*)?$|^\.\d+$/.test(p))) return null;
  // 초 앞의 칸(분, 시)은 정수만
  if (parts.slice(0, -1).some((p) => p.includes("."))) return null;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** 숫자 입력칸의 글을 값으로: 비었거나 숫자가 아니면 null, 범위를 벗어나면 끝값으로 (소수점 쉼표도 받음) */
export function parseNumberInput(text: string, min: number, max: number): number | null {
  const v = text.trim().replace(",", ".");
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return null;
  return Math.min(max, Math.max(min, Number(v)));
}

// ───────── 음악 ─────────

export interface MusicItem {
  id: string;
  path: string;
  name: string;
  duration: number;
  /** 시작곡: 영상 맨 처음에 이 곡이 나온다 (목록에서 하나만) */
  first?: boolean;
}

/** 시작곡 정하기 (id가 null이면 해제). 하나만 남긴다 */
export const setFirstMusic = (l: MusicItem[], id: string | null): MusicItem[] =>
  l.map(({ first: _f, ...m }) => (m.id === id ? { ...m, first: true } : m));

export function addMusic(list: MusicItem[], info: { path: string; duration: number }, id: string): MusicItem[] {
  return [...list, { id, name: basename(info.path), ...info }]; // 같은 곡을 반복해서 쓸 수 있으므로 중복 허용
}
export const removeMusic = (l: MusicItem[], id: string) => l.filter((m) => m.id !== id);
export function moveMusic(l: MusicItem[], id: string, dir: -1 | 1): MusicItem[] {
  const i = l.findIndex((m) => m.id === id);
  const k = i + dir;
  if (i < 0 || k < 0 || k >= l.length) return l;
  const c = [...l];
  [c[i], c[k]] = [c[k], c[i]];
  return c;
}
export const musicTotal = (l: MusicItem[]) => l.reduce((a, m) => a + m.duration, 0);

// ───────── 출력 설정 ─────────

export type Resolution = "source" | "2160" | "1080" | "720";

/** UI 설정. 'source'는 첫 번째 클립 기준으로 프로젝트를 만들 때 확정된다. */
export type EncodeMode = "auto" | "fixed" | "software";
export type QualityLevel = "balanced" | "high";

/** 자동 화질 단계: 목표 VMAF와 평균 비트레이트 상한 */
/** label: 목록에 보일 이름, short: 요약 줄에 쓰는 짧은 이름. 부를 때마다 현재 언어로 번역 */
export const QUALITY_LEVELS: Record<QualityLevel, { targetVmaf: number; capMbps: number; readonly label: string; readonly short: string }> = {
  balanced: { targetVmaf: 93, capMbps: 60, get label() { return tr("quality.balanced"); }, get short() { return tr("quality.balancedShort"); } },
  high: { targetVmaf: 96, capMbps: 90, get label() { return tr("quality.high"); }, get short() { return tr("quality.highShort"); } },
};

export interface UiSettings {
  /** auto: 영상을 분석해 하드웨어 품질 모드 값을 자동 선택 / fixed: 고정 비트레이트 / software: x265 2-pass(매우 느림) */
  encodeMode: EncodeMode;
  quality: QualityLevel;
  resolution: Resolution;
  fps: "source" | number;
  codec: VideoCodec;
  videoBitrateMbps: number;
  audioBitrateKbps: number;
  color: ColorMode;
  /** 자동 색 보정 강도 0~1 */
  colorStrength: number;
  /** 자동 색 보정 스타일 */
  colorStyle: import("./color").ColorStyle;
  /** LUT 모드에서 쓸 .cube 파일 */
  lutPath: string | null;
  /** 음악 페이드인(초, 영상 시작) */
  musicFadeInSec: number;
  /** 음악 페이드아웃(초, 영상 끝) */
  musicFadeOutSec: number;
  /** 음악이 영상보다 짧으면 반복해서 채우기 */
  musicRepeat: boolean;
  /** 음악을 무작위 순서로 (같은 곡이 이어지지 않게) */
  musicShuffle: boolean;
  /** 무작위 순서를 정하는 값 ("다시 섞기"로 바꾼다). 저장해 두어 미리보기와 결과가 같다 */
  musicSeed: number;
  /** 원본 영상의 소리: drop(빼기) / keep(유지, 음악이 있으면 섞기) */
  originalAudio: "drop" | "keep";
  /** 원본 소리 크기 0~2 (1 = 그대로) */
  originalVolume: number;
  /** 음악 크기 0~2 (1 = 그대로) */
  musicVolume: number;
  /** 곡마다 소리 크기를 같게 맞추기 */
  musicNormalize: boolean;
  /** 출력 폴더. null이면 기본 폴더(~/Movies/Dadumi) */
  outputDir: string | null;
  /** 출력 파일명 규칙 (예: "{name}_edit", "{date}_{project}") */
  nameRule: string;
  /** 큐에 넣을 때마다 저장 창으로 위치/이름을 묻기 */
  askEachTime: boolean;
}

export const DEFAULT_SETTINGS: UiSettings = {
  encodeMode: "auto",
  quality: "balanced",
  resolution: "source",
  fps: "source",
  codec: "hevc_videotoolbox",
  videoBitrateMbps: 60,
  audioBitrateKbps: 320,
  color: "auto",
  colorStrength: 0.7,
  colorStyle: "auto",
  lutPath: null,
  musicFadeInSec: 0,
  musicFadeOutSec: 3,
  musicRepeat: true,
  musicShuffle: false,
  musicSeed: 1,
  originalAudio: "drop",
  originalVolume: 1,
  musicVolume: 1,
  musicNormalize: false,
  outputDir: null,
  nameRule: "{name}_edit",
  askEachTime: false,
};

/** 글자 값 설정이 받을 수 있는 값 (UiSettings의 타입과 같게) */
export const SETTING_CHOICES: Partial<Record<keyof UiSettings, readonly unknown[]>> = {
  encodeMode: ["auto", "fixed", "software"] satisfies EncodeMode[],
  quality: ["balanced", "high"] satisfies QualityLevel[],
  resolution: ["source", "2160", "1080", "720"] satisfies Resolution[],
  codec: ["h264_videotoolbox", "hevc_videotoolbox", "libx264", "libx265"] satisfies VideoCodec[],
  color: ["none", "auto", "lut"] satisfies ColorMode[],
  colorStyle: ["auto", "natural", "standard", "vivid", "clear", "night"] satisfies import("./color").ColorStyle[],
  originalAudio: ["drop", "keep"] satisfies UiSettings["originalAudio"][],
};

/**
 * 밖에서 읽은 설정(프로젝트 파일, 저장된 설정·프리셋)을 UiSettings로 맞춘다.
 * 설정 값은 ffmpeg 인자·필터에 들어가므로, 모르는 키는 버리고 타입이나 허용 값이 틀린 키는 기본값으로 둔다.
 */
export function sanitizeSettings(raw: unknown): UiSettings {
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== "object") return out as unknown as UiSettings;
  const r = raw as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof UiSettings)[]) {
    const v = r[k];
    if (v === undefined) continue;
    const d = DEFAULT_SETTINGS[k];
    const choices = SETTING_CHOICES[k];
    const ok = choices
      ? choices.includes(v)
      : k === "fps"
        ? v === "source" || (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 240)
        : k === "lutPath" || k === "outputDir"
          ? v === null || typeof v === "string"
          : typeof d === "number"
            ? typeof v === "number" && Number.isFinite(v)
            : typeof v === typeof d;
    if (ok) out[k] = v;
  }
  return out as unknown as UiSettings;
}

/** 반올림된 NTSC 계열 값을 정확한 분수로 (29.97 → 30000/1001) */
const NTSC_RATES: Record<string, string> = { "23.976": "24000/1001", "29.97": "30000/1001", "59.94": "60000/1001" };

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** 해상도 프리셋은 짧은 변 기준 (세로 영상도 같은 규칙). 원본 비율 유지. */
export function resolveSize(res: Resolution, first?: { width?: number; height?: number }): { width: number; height: number } {
  const w = first?.width ?? 1920;
  const h = first?.height ?? 1080;
  if (res === "source") return { width: even(w), height: even(h) };
  const short = Number(res);
  const k = short / Math.min(w, h);
  return { width: even(w * k), height: even(h * k) };
}

export function resolveOutput(s: UiSettings, clips: Clips, path: string): OutputSettings {
  const first = clips[0];
  const { width, height } = resolveSize(s.resolution, first);
  const fps = s.fps === "source" ? (first?.fps ?? 30) : s.fps;
  const fpsExpr = s.fps === "source" ? first?.fpsExpr : NTSC_RATES[String(s.fps)];
  const mode = s.encodeMode ?? "auto";
  const q = QUALITY_LEVELS[s.quality ?? "balanced"];
  return {
    path,
    width,
    height,
    fps,
    ...(fpsExpr ? { fpsExpr } : {}),
    codec: mode === "auto" ? "hevc_videotoolbox" : mode === "software" ? "libx265" : s.codec,
    videoBitrateMbps: s.videoBitrateMbps,
    audioBitrateKbps: s.audioBitrateKbps,
    color: s.color,
    colorStrength: s.colorStrength ?? 0.7,
    colorStyle: s.colorStyle ?? "auto",
    ...(s.color === "lut" && s.lutPath ? { lutPath: s.lutPath } : {}),
    musicFadeInSec: s.musicFadeInSec ?? 0,
    musicFadeOutSec: s.musicFadeOutSec,
    musicRepeat: s.musicRepeat ?? true,
    ...(s.musicShuffle ? { musicShuffle: (s.musicSeed ?? 1) >>> 0 } : {}),
    ...((s.originalAudio ?? "drop") === "keep" ? { originalAudio: "keep" as const, originalVolume: s.originalVolume ?? 1 } : {}),
    ...((s.musicVolume ?? 1) !== 1 ? { musicVolume: s.musicVolume } : {}),
    ...(s.musicNormalize ? { musicNormalize: true } : {}),
    tenBit: true,
    ...(mode === "auto" ? { autoQuality: { targetVmaf: q.targetVmaf, capMbps: q.capMbps } } : {}),
    ...(mode === "software" ? { multiPass: true } : {}),
  };
}

/** 저장 파일명 제안: 첫 클립 이름 + _edit.mp4 */
export function suggestName(clips: Clips, projectName?: string): string {
  const base = (projectName?.trim() || clips[0]?.name || "output").replace(/\.[^.]+$/, "");
  return `${base}_edit.mp4`;
}

/** loudness: 곡 경로 → 잰 소리 크기(LUFS). 음악 크기 맞추기에 쓴다 */
export function toMusicRefs(l: MusicItem[], loudness?: Record<string, number>): MusicRef[] {
  return l.map((m) => ({
    path: m.path,
    duration: m.duration,
    ...(loudness?.[m.path] !== undefined ? { loudness: loudness[m.path] } : {}),
    ...(m.first ? { first: true } : {}),
  }));
}
