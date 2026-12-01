import { basename, sanitizeSettings, type ClipInfo, type EditorClip, type MusicItem, type OutputMode, type UiSettings } from "./editor";
import { safeFpsExpr } from "./project";
import type { ClipColorStyle, ColorStats } from "./color";
import { nsT } from "../i18n";

const t = nsT("queue");
/** 이름 없는 프로젝트의 저장값: 언어와 상관없이 한국어로 둔다 (App.tsx가 화면에서 "제목 없음"/"Untitled" 등으로 바꿔 보여 준다) */
const UNTITLED_STORED = "제목 없음";

const CLIP_STYLES: string[] = ["auto", "natural", "standard", "vivid", "clear", "night", "none"];

/** 프로젝트 파일 확장자 (내용은 JSON) */
export const PROJECT_EXT = "dadumi";
/** 이전 이름(MiniCut) 때의 확장자. 계속 열 수 있다. */
export const LEGACY_PROJECT_EXT = "minicut";
export const PROJECT_EXTS = [PROJECT_EXT, LEGACY_PROJECT_EXT];
/** 프로젝트 파일 경로인지 (.dadumi 또는 예전 .minicut) */
export const isProjectPath = (p: string) => PROJECT_EXTS.some((e) => p.toLowerCase().endsWith(`.${e}`));
/** 파일 안의 앱 이름. 예전 이름으로 저장된 파일도 받는다. */
const APP_NAMES = ["Dadumi", "MiniCut"];

/** 편집 상태를 담는 가벼운 프로젝트: 업로드 영상 1편 = 프로젝트 1개 */
export interface ProjectDoc {
  app: "Dadumi";
  version: 1;
  name: string;
  clips: EditorClip[];
  music: MusicItem[];
  settings: UiSettings;
  /** 결과 방식 (없던 예전 파일은 합치기) */
  mode: OutputMode;
}

export function makeDoc(name: string, clips: EditorClip[], music: MusicItem[], settings: UiSettings, mode: OutputMode = "join"): ProjectDoc {
  return { app: "Dadumi", version: 1, name, clips, music, settings, mode };
}

export const serializeProject = (d: ProjectDoc) => JSON.stringify(d, null, 2);

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === "string";
/** 원본 경로는 절대 경로만 받는다 (ffmpeg에 입력으로 넘기므로 "http:"·"concat:" 같은 프로토콜 주소는 버린다) */
const isAbsPath = (x: unknown): x is string => isStr(x) && x.startsWith("/");
const isColorStats = (x: unknown): x is ColorStats =>
  !!x && typeof x === "object" && ["lo", "hi", "avg", "sat"].every((k) => isNum((x as Record<string, unknown>)[k]));

/**
 * 아직 원본 정보(길이·해상도 등)가 다 채워지지 않은 프로젝트.
 * 사람이나 다른 프로그램(AI 에이전트 등)이 직접 쓴 파일은 경로만 있어도 되고, 연 뒤 ffprobe로 채운다 (completeProject).
 */
export type DraftClip = Omit<EditorClip, "duration"> & { duration?: number };
export type DraftMusic = Omit<MusicItem, "duration"> & { duration?: number };
export interface ProjectDraft extends Omit<ProjectDoc, "clips" | "music"> {
  clips: DraftClip[];
  music: DraftMusic[];
}

/**
 * 프로젝트 파일을 읽어 검증한다. 형식이 틀리면 사람이 읽을 수 있는 오류를 던진다.
 * 길이(duration)가 없는 클립·곡도 받는다 — 앱이 저장한 파일에는 늘 있고, 직접 쓴 파일이면 completeProject로 채운다.
 * clips·music이 없으면 빈 목록, segments가 없으면 전체 사용.
 */
export function parseProjectDraft(text: string): ProjectDraft {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error(t("project.notJson"));
  }
  if (!v || !APP_NAMES.includes(v.app as string)) throw new Error(t("project.notDadumi"));
  if (v.version !== 1) throw new Error(t("project.badVersion", { version: String(v.version) }));
  const rawClips = v.clips ?? [];
  const rawMusic = v.music ?? [];
  if (!Array.isArray(rawClips) || !Array.isArray(rawMusic)) throw new Error(t("project.noLists"));
  const stamp = Date.now();
  const clips: DraftClip[] = rawClips.map((c: Record<string, unknown>, i: number) => {
    if (!c || !isAbsPath(c.path) || (c.duration !== undefined && !(isNum(c.duration) && c.duration > 0)) || (c.segments !== undefined && !Array.isArray(c.segments)))
      throw new Error(t("project.badClip", { index: i + 1 }));
    const segments = ((c.segments ?? []) as Record<string, unknown>[])
      .filter((s) => s && isNum(s.start) && isNum(s.end) && (s.start as number) >= 0 && (s.end as number) > (s.start as number))
      .map((s) => ({ start: s.start as number, end: s.end as number }))
      .sort((a, b) => a.start - b.start);
    return {
      id: isStr(c.id) ? c.id : `c${i}-${stamp}`,
      path: c.path,
      name: isStr(c.name) ? c.name : basename(c.path),
      ...(isNum(c.duration) ? { duration: c.duration } : {}),
      ...(isNum(c.width) ? { width: c.width } : {}),
      ...(isNum(c.height) ? { height: c.height } : {}),
      ...(c.colorRange === "tv" || c.colorRange === "pc" ? { colorRange: c.colorRange } : {}),
      ...(isStr(c.sar) && c.sar ? { sar: c.sar } : {}),
      ...(isNum(c.rotation) ? { rotation: c.rotation } : {}),
      ...(isNum(c.fps) ? { fps: c.fps } : {}),
      ...(safeFpsExpr(c.fpsExpr) ? { fpsExpr: c.fpsExpr as string } : {}),
      ...(isColorStats(c.colorStats) ? { colorStats: c.colorStats } : {}),
      ...(isStr(c.compound) && c.compound ? { compound: c.compound } : {}),
      ...(typeof c.hasAudio === "boolean" ? { hasAudio: c.hasAudio } : {}),
      ...(isStr(c.colorStyle) && CLIP_STYLES.includes(c.colorStyle) ? { colorStyle: c.colorStyle as ClipColorStyle } : {}),
      segments,
    };
  });
  const music: DraftMusic[] = rawMusic
    .filter((m: Record<string, unknown>) => m && isAbsPath(m.path) && (m.duration === undefined || (isNum(m.duration) && m.duration > 0)))
    .map((m: Record<string, unknown>, i: number) => ({
      id: isStr(m.id) ? m.id : `m${i}-${stamp}`,
      path: m.path as string,
      name: isStr(m.name) ? m.name : basename(m.path as string),
      ...(isNum(m.duration) ? { duration: m.duration } : {}),
      ...(m.first === true ? { first: true } : {}),
    }));
  const settings = sanitizeSettings(v.settings);
  return { app: "Dadumi", version: 1, name: isStr(v.name) ? v.name : UNTITLED_STORED, clips, music, settings, mode: v.mode === "each" ? "each" : "join" };
}

/** 원본 정보가 다 있는 프로젝트만 받는다 (앱이 저장한 파일·자동 보관). 길이 없는 클립은 오류, 길이 없는 곡은 버린다. */
export function parseProject(text: string): ProjectDoc {
  const d = parseProjectDraft(text);
  const bad = d.clips.findIndex((c) => c.duration === undefined);
  if (bad >= 0) throw new Error(t("project.badClip", { index: bad + 1 }));
  return { ...d, clips: d.clips as EditorClip[], music: d.music.filter((m): m is MusicItem => m.duration !== undefined) };
}

/** 원본 정보를 ffprobe로 다시 읽어야 하는 클립인지: 길이나 해상도가 없으면 */
const clipNeedsProbe = (c: DraftClip) => c.duration === undefined || c.width === undefined || c.height === undefined;

/** completeProject에 넘기는 원본 정보 읽기 (앱에서는 ffprobe). 실패하면 throw */
export type ProbeFn = (path: string) => Promise<Omit<ClipInfo, "path">>;

/**
 * 빠진 원본 정보를 채워 완전한 프로젝트로 만든다. 같은 파일은 한 번만 읽는다.
 * 읽지 못한 파일: 길이가 이미 있으면 그대로 두고(외장 드라이브 분리 등 — 앱이 "원본 없음"으로 보여 줌), 없으면 빼고 failed에 담는다.
 * 구간은 원본 길이 안으로 자른다. incomplete: 빠진 정보가 있던 파일인지 (앱은 "저장 안 한 변경"으로 보여 저장을 권한다)
 */
export async function completeProject(d: ProjectDraft, probe: ProbeFn): Promise<{ doc: ProjectDoc; failed: string[]; incomplete: boolean }> {
  const want = new Set<string>([...d.clips.filter(clipNeedsProbe).map((c) => c.path), ...d.music.filter((m) => m.duration === undefined).map((m) => m.path)]);
  const got = new Map<string, Omit<ClipInfo, "path"> | null>();
  for (const p of want) got.set(p, await probe(p).catch(() => null));
  const failed = new Set<string>();
  const clips: EditorClip[] = [];
  for (const c of d.clips) {
    const info = got.get(c.path);
    const full = info ? { ...c, ...info, path: c.path } : c;
    if (full.duration === undefined) {
      failed.add(c.path);
      continue;
    }
    const dur = full.duration;
    const segments = full.segments.filter((s) => s.start < dur).map((s) => ({ start: s.start, end: Math.min(s.end, dur) }));
    clips.push({ ...full, duration: dur, segments });
  }
  const music: MusicItem[] = [];
  for (const m of d.music) {
    const dur = m.duration ?? got.get(m.path)?.duration;
    if (dur === undefined) failed.add(m.path);
    else music.push({ ...m, duration: dur });
  }
  return { doc: makeDoc(d.name, clips, music, d.settings, d.mode), failed: [...failed], incomplete: want.size > 0 };
}

/** "/a/b/여행.dadumi" → "여행" (예전 .minicut도) */
export const projectNameFromPath = (p: string) => basename(p).replace(new RegExp(`\\.(${PROJECT_EXTS.join("|")})$`, "i"), "");

/** 저장 경로에 확장자가 없으면 붙인다 (예전 .minicut 파일은 그 이름 그대로 저장) */
export const withProjectExt = (p: string) => (isProjectPath(p) ? p : `${p}.${PROJECT_EXT}`);

/** 프로젝트에서 참조하는 모든 원본 경로 (원본 없음 확인용) */
export const referencedPaths = (d: Pick<ProjectDoc, "clips" | "music">) => [...d.clips.map((c) => c.path), ...d.music.map((m) => m.path)];
