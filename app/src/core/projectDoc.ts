import { basename, sanitizeSettings, type EditorClip, type MusicItem, type OutputMode, type UiSettings } from "./editor";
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

/** 프로젝트 파일을 읽어 검증한다. 형식이 틀리면 사람이 읽을 수 있는 오류를 던진다. */
export function parseProject(text: string): ProjectDoc {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error(t("project.notJson"));
  }
  if (!v || !APP_NAMES.includes(v.app as string)) throw new Error(t("project.notDadumi"));
  if (v.version !== 1) throw new Error(t("project.badVersion", { version: String(v.version) }));
  if (!Array.isArray(v.clips) || !Array.isArray(v.music)) throw new Error(t("project.noLists"));
  const clips: EditorClip[] = v.clips.map((c: Record<string, unknown>, i: number) => {
    if (!isAbsPath(c.path) || !isNum(c.duration) || !Array.isArray(c.segments)) throw new Error(t("project.badClip", { index: i + 1 }));
    const segments = (c.segments as Record<string, unknown>[])
      .filter((s) => isNum(s.start) && isNum(s.end) && (s.end as number) > (s.start as number))
      .map((s) => ({ start: s.start as number, end: s.end as number }));
    return {
      id: isStr(c.id) ? c.id : `c${i}-${Date.now()}`,
      path: c.path,
      name: isStr(c.name) ? c.name : basename(c.path),
      duration: c.duration,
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
  const music: MusicItem[] = v.music
    .filter((m: Record<string, unknown>) => isAbsPath(m.path) && isNum(m.duration))
    .map((m: Record<string, unknown>, i: number) => ({
      id: isStr(m.id) ? m.id : `m${i}-${Date.now()}`,
      path: m.path as string,
      name: isStr(m.name) ? m.name : basename(m.path as string),
      duration: m.duration as number,
      ...(m.first === true ? { first: true } : {}),
    }));
  const settings = sanitizeSettings(v.settings);
  return makeDoc(isStr(v.name) ? v.name : UNTITLED_STORED, clips, music, settings, v.mode === "each" ? "each" : "join");
}

/** "/a/b/여행.dadumi" → "여행" (예전 .minicut도) */
export const projectNameFromPath = (p: string) => basename(p).replace(new RegExp(`\\.(${PROJECT_EXTS.join("|")})$`, "i"), "");

/** 저장 경로에 확장자가 없으면 붙인다 (예전 .minicut 파일은 그 이름 그대로 저장) */
export const withProjectExt = (p: string) => (isProjectPath(p) ? p : `${p}.${PROJECT_EXT}`);

/** 프로젝트에서 참조하는 모든 원본 경로 (원본 없음 확인용) */
export const referencedPaths = (d: Pick<ProjectDoc, "clips" | "music">) => [...d.clips.map((c) => c.path), ...d.music.map((m) => m.path)];
