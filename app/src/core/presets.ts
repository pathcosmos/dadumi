import type { MusicItem, UiSettings } from "./editor";
import { nsT } from "../i18n";

const t = nsT("output");

/** 출력 설정 + 음악 목록을 이름으로 저장 (자주 쓰는 조합: 늘 같은 음악과 같은 출력 옵션) */
export interface Preset {
  name: string;
  settings: UiSettings;
  music: MusicItem[];
}

export function savePreset(list: Preset[], p: Preset): Preset[] {
  const name = p.name.trim();
  if (!name) throw new Error(t("presets.emptyName"));
  const next = { ...p, name };
  return list.some((x) => x.name === name) ? list.map((x) => (x.name === name ? next : x)) : [...list, next];
}

export const deletePreset = (list: Preset[], name: string): Preset[] => list.filter((p) => p.name !== name);

export function parsePresets(raw: string | null): Preset[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((p) => p && typeof p.name === "string" && p.settings && Array.isArray(p.music)) : [];
  } catch {
    return [];
  }
}
