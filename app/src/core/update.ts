/**
 * 업데이트: 새 릴리스 감지와 안내에 쓰는 순수 함수 (실제 확인·설치는 @tauri-apps/plugin-updater).
 *
 * 릴리스마다 GitHub 최신 릴리스에 latest.json을 올린다 (scripts/build-release.py가 만든다).
 *   { version, notes(영어), notes_i18n: { ko: "...", en: "...", ... }, pub_date, platforms: { "darwin-aarch64": { url, signature } } }
 * notes_i18n은 Tauri 형식에 없는 필드라 Update.rawJson에서 읽는다.
 */

/** 다운로드 페이지 (업데이트를 못 할 때 직접 받도록 안내) */
export const RELEASES_URL = "https://github.com/pathcosmos/dadumi/releases/latest";

/** 자동 확인 간격: 켤 때 한 번, 켜 둔 동안에는 이만큼 지나면 다시 */
export const AUTO_CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
/** 켠 직후에는 미리보기·환경 점검과 겹치지 않게 잠깐 기다린다 */
export const AUTO_CHECK_DELAY_MS = 8000;

/** 지금 언어의 릴리스 노트: 그 언어 → (번체면 간체) → 영어 → notes */
export function pickNotes(raw: unknown, lng: string, fallback?: string): string {
  const all = raw && typeof raw === "object" ? (raw as { notes_i18n?: unknown }).notes_i18n : undefined;
  const map = all && typeof all === "object" ? (all as Record<string, unknown>) : {};
  const order = [lng, ...(lng === "zh-Hant" ? ["zh-Hans"] : []), "en"];
  for (const l of order) {
    const v = map[l];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return (fallback ?? "").trim();
}

/** 릴리스 노트(Markdown 일부) → 화면에 그릴 줄. 굵게·코드 표시는 떼고 목록은 글머리표로 */
export interface NoteLine {
  kind: "head" | "item" | "text";
  text: string;
}
export function noteLines(md: string): NoteLine[] {
  const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim();
  const out: NoteLine[] = [];
  for (const raw of md.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    const item = /^[-*]\s+(.*)$/.exec(l);
    if (item) out.push({ kind: "item", text: plain(item[1]) });
    else if (/^\*\*[^*]+\*\*$/.test(l) || /^#{1,6}\s/.test(l)) out.push({ kind: "head", text: plain(l.replace(/^#+\s*/, "")) });
    else out.push({ kind: "text", text: plain(l) });
  }
  return out;
}

/** 자동 확인을 할 때인지 (마지막 확인 시각 기준) */
export function dueForCheck(last: number | null, now: number): boolean {
  return last === null || !Number.isFinite(last) || now - last >= AUTO_CHECK_EVERY_MS || now < last;
}

/** 내려받은 양 → "12.3 / 48.0 MB" 또는 "12.3 MB" */
export function progressText(done: number, total: number | null): string {
  const mb = (n: number) => (n / 1e6).toFixed(1);
  return total ? `${mb(done)} / ${mb(total)} MB` : `${mb(done)} MB`;
}

/** 업데이트 설치가 실패한 이유 중 사용자가 고칠 수 있는 것 (앱 위치) */
export type InstallProblem = "readOnly" | "permission" | null;
export function installProblem(error: string): InstallProblem {
  // dmg 안에서 바로 실행: 읽기 전용 볼륨이라 바꿀 수 없다
  if (/read-only file system|os error 30/i.test(error)) return "readOnly";
  // 관리자가 아니어서 /Applications에 쓸 수 없거나, 관리자 암호 창에서 취소
  if (/permission denied|operation not permitted|os error (1|13)\b|not authorized|user canceled/i.test(error)) return "permission";
  return null;
}
