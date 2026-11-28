import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import { applyLanguage, isLanguage, isLanguagePref, LANGUAGES, SUPPORTED, type LanguagePref } from "../i18n";

/** Rust get_language / set_language / "language-changed" 이벤트가 주는 값 */
interface LanguageState {
  pref: LanguagePref;
  lng: string;
  system: string[];
}

/**
 * 화면 언어 고르기. 언어 설정은 Rust가 저장하고(네이티브 메뉴도 같은 언어로 다시 만든다),
 * 화면은 그 결과(lng)를 따른다. 메뉴 보기 > 언어에서 바꿔도 이벤트로 함께 바뀐다.
 * 항상 그려지는 상단 막대 안에 있어서, 시작할 때 언어를 맞추는 일도 여기서 한다.
 */
export function LanguagePicker() {
  const { t } = useTranslation("queue");
  const [pref, setPref] = useState<LanguagePref>("auto");

  useEffect(() => {
    let alive = true;
    const apply = (s: LanguageState | null | undefined) => {
      if (!alive || !s) return;
      if (isLanguagePref(s.pref)) setPref(s.pref);
      if (isLanguage(s.lng)) void applyLanguage(s.lng);
    };
    // Rust 명령이 아직 없거나(개발 중) 실패해도 조용히 지금 언어로 둔다
    invoke<LanguageState>("get_language").then(apply).catch(() => {});
    const un = listen<LanguageState>("language-changed", (e) => apply(e.payload)).catch(() => null);
    return () => {
      alive = false;
      void un.then((f) => f?.());
    };
  }, []);

  const choose = (v: string) => {
    if (!isLanguagePref(v)) return;
    setPref(v);
    invoke<LanguageState>("set_language", { pref: v })
      .then((s) => {
        if (s && isLanguage(s.lng)) void applyLanguage(s.lng);
      })
      .catch(() => {
        // Rust 쪽이 없으면 화면만이라도 바꾼다 (자동이면 그대로)
        if (isLanguage(v)) void applyLanguage(v);
      });
  };

  return (
    <select className="langpick" aria-label={t("language.label")} title={t("language.label")} value={pref} onChange={(e) => choose(e.target.value)}>
      <option value="auto">{t("language.auto")}</option>
      {SUPPORTED.map((l) => (
        <option key={l} value={l} lang={l}>{LANGUAGES[l]}</option>
      ))}
    </select>
  );
}
