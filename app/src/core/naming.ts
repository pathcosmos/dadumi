import { basename } from "./editor";
import { nsT } from "../i18n";

const t = nsT("output");

/** 출력 파일명 규칙에 쓰는 값 */
export interface NameContext {
  /** 프로젝트 이름 (없으면 빈 문자열) */
  project: string;
  /** 첫 영상 파일 경로 */
  firstPath: string;
  /** 오늘 날짜 (테스트용으로 주입) */
  today: Date;
}

/** 규칙에 쓸 수 있는 토큰 (토큰 자체는 번역하지 않는다) */
export const NAME_TOKEN_IDS = ["name", "project", "file", "date", "today"] as const;
/** 토큰과 설명 (설명은 현재 언어) */
export const nameTokens = (): [string, string][] => NAME_TOKEN_IDS.map((k) => [`{${k}}`, t(`naming.${k}`)]);

export const DEFAULT_NAME_RULE = "{name}_edit";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** 파일명에서 촬영 날짜 추출: VID_20261004_142213 / 20261004 / 2026-10-04 */
export function shotDate(path: string): string | null {
  const m = /(?:^|[^\d])(20\d{2})-?(\d{2})-?(\d{2})(?:[^\d]|$)/.exec(basename(path));
  if (!m) return null;
  const [, y, mo, d] = m;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  return `${y}-${mo}-${d}`;
}

/** 파일 이름에 쓸 수 없는 문자 정리 */
export const sanitize = (s: string) => s.replace(/[/\\:*?"<>|\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().replace(/^\.+/, "");

/** 규칙 → 파일 이름(확장자 .mp4 포함) */
export function fileNameFromRule(rule: string, ctx: NameContext): string {
  const file = basename(ctx.firstPath).replace(/\.[^.]+$/, "");
  const vals: Record<string, string> = {
    "{name}": ctx.project.trim() || file || "output",
    "{project}": ctx.project.trim(),
    "{file}": file,
    "{date}": shotDate(ctx.firstPath) ?? ymd(ctx.today),
    "{today}": ymd(ctx.today),
  };
  let out = (rule.trim() || DEFAULT_NAME_RULE).replace(/\{[a-z]+\}/g, (t) => vals[t] ?? t);
  out = sanitize(out).replace(/\.mp4$/i, "");
  return `${out || "output"}.mp4`;
}

/** 같은 이름이 있으면 _2, _3 … 을 붙인 경로 (taken: 이미 쓰이거나 큐에 잡힌 경로) */
export function uniquePath(dir: string, fileName: string, taken: (p: string) => boolean): string {
  const base = fileName.replace(/\.mp4$/i, "");
  const d = dir.replace(/\/+$/, "");
  let p = `${d}/${base}.mp4`;
  for (let i = 2; taken(p); i++) p = `${d}/${base}_${i}.mp4`;
  return p;
}
