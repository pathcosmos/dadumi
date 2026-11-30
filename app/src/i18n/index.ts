/**
 * 다국어(i18n): i18next 인스턴스 하나를 앱 전체(화면·core 모듈)가 같이 쓴다.
 *
 * - 문구는 src/locales/<언어>/<이름공간>.json 에 있다. 한국어(ko)가 원문이자 기본값.
 * - native.json 은 Rust 쪽(메뉴·알림·오류 문구)이 include_str! 로 읽는다.
 * - 화면 컴포넌트는 useTranslation("<ns>"), core 모듈은 nsT("<ns>") 로 번역한다.
 *   모듈을 불러올 때 한 번만 번역해 상수로 두면 언어를 바꿔도 안 바뀌므로, 부를 때마다 번역한다.
 * - 테스트(vitest)에서는 저장된 설정이 없으니 언제나 한국어 → 기존 한국어 단언이 그대로 통한다.
 */
import i18next, { type TFunction } from "i18next";
import { initReactI18next } from "react-i18next";
import app from "../locales/ko/app.json";
import editor from "../locales/ko/editor.json";
import output from "../locales/ko/output.json";
import engine from "../locales/ko/engine.json";
import queue from "../locales/ko/queue.json";

/** 타입 기준(원문): 한국어 카탈로그 */
export const koResources = { app, editor, output, engine, queue };
export type Namespace = keyof typeof koResources;
export const NAMESPACES = Object.keys(koResources) as Namespace[];

/** 지원 언어: 코드 → 그 언어로 쓴 이름 (언어 선택 목록에 그대로 보인다) */
export const LANGUAGES = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  "pt-BR": "Português (Brasil)",
  it: "Italiano",
  ru: "Русский",
  pl: "Polski",
  nl: "Nederlands",
  vi: "Tiếng Việt",
  th: "ไทย",
  id: "Bahasa Indonesia",
} as const;
export type Language = keyof typeof LANGUAGES;
export const SUPPORTED = Object.keys(LANGUAGES) as Language[];
/** 언어 설정: "auto" = macOS 언어를 따른다 */
export type LanguagePref = Language | "auto";
/** 테스트 기본 언어 (테스트는 한국어 문구를 확인한다) */
export const DEFAULT_LANGUAGE: Language = "ko";
/** macOS 언어가 지원 목록에 없을 때 */
export const FALLBACK_LANGUAGE: Language = "en";

/**
 * macOS 선호 언어 목록(예: ["ko-KR", "en-US"], ["zh-Hant-TW"], ["pt-PT"])에서 지원 언어를 고른다.
 * 앞에서부터 처음 맞는 것. 하나도 없으면 영어.
 */
export function resolveLanguage(preferred: readonly string[]): Language {
  for (const raw of preferred) {
    const tag = raw.replace(/_/g, "-");
    const exact = SUPPORTED.find((l) => l.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const [base, ...rest] = tag.split("-");
    const lower = base.toLowerCase();
    if (lower === "zh") {
      const sub = rest.map((r) => r.toLowerCase());
      // 번체: Hant 표기 또는 대만·홍콩·마카오. 나머지(Hans, CN, SG, 표기 없음)는 간체
      return sub.includes("hant") || sub.some((r) => ["tw", "hk", "mo"].includes(r)) ? "zh-Hant" : "zh-Hans";
    }
    if (lower === "pt") return "pt-BR"; // 포르투갈어는 브라질 번역 하나만 둔다
    if (lower === "in") return "id"; // 예전 인도네시아어 코드
    const base1 = SUPPORTED.find((l) => l.toLowerCase() === lower);
    if (base1) return base1;
  }
  return FALLBACK_LANGUAGE;
}

export const isLanguage = (s: unknown): s is Language => typeof s === "string" && (SUPPORTED as string[]).includes(s);
export const isLanguagePref = (s: unknown): s is LanguagePref => s === "auto" || isLanguage(s);

/** 모든 언어의 카탈로그 (빌드에 함께 들어간다. 언어당 수십 KB) */
const files = import.meta.glob<{ default: Record<string, unknown> }>("../locales/*/*.json", { eager: true });
export function allResources(): Record<string, Record<string, Record<string, unknown>>> {
  const out: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [path, mod] of Object.entries(files)) {
    const m = /locales\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!m) continue;
    (out[m[1]] ??= {})[m[2]] = mod.default;
  }
  return out;
}

/** 지난번에 쓴 언어 (첫 화면을 그 언어로 그리려고 기억해 둔다. 실제 결정은 Rust get_language) */
export const LANGUAGE_CACHE_KEY = "language";
/** 기억해 둔 언어가 없을 때(첫 실행): 시스템 선호 언어, 지원하지 않으면 영어. 테스트에서는 한국어 */
export function initialLanguage(cached: string | null, preferred: readonly string[], test: boolean): Language {
  if (isLanguage(cached)) return cached;
  return test ? DEFAULT_LANGUAGE : resolveLanguage(preferred);
}
function cachedLanguage(): Language {
  let v: string | null = null;
  try {
    v = globalThis.localStorage?.getItem(LANGUAGE_CACHE_KEY) ?? null;
  } catch {
    /* 저장소를 못 읽으면 시스템 언어로 */
  }
  const nav = globalThis.navigator;
  const preferred = nav ? (nav.languages?.length ? nav.languages : [nav.language]) : [];
  return initialLanguage(v, preferred, import.meta.env.MODE === "test");
}

export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  resources: allResources(),
  lng: cachedLanguage(),
  fallbackLng: { "zh-Hant": ["zh-Hans", "en"], default: ["en", "ko"] },
  supportedLngs: SUPPORTED,
  load: "currentOnly",
  ns: NAMESPACES,
  defaultNS: "app",
  interpolation: { escapeValue: false }, // React가 이스케이프한다
  returnNull: false,
  initAsync: false, // 리소스가 이미 있으니 바로(동기) 준비
  react: { useSuspense: false },
});

/** core 모듈용: 이름공간을 고정한 t. 부를 때의 현재 언어로 번역한다 */
export function nsT<N extends Namespace>(ns: N): TFunction<N> {
  return i18n.getFixedT(null, ns);
}

/** 지금 화면 언어 */
export const currentLanguage = (): Language => (isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE);

/** 화면 언어 바꾸기 (+ 다음 실행 첫 화면용으로 기억) */
export async function applyLanguage(lng: Language): Promise<void> {
  try {
    globalThis.localStorage?.setItem(LANGUAGE_CACHE_KEY, lng);
  } catch {
    /* 저장 못 해도 지금 화면은 바꾼다 */
  }
  if (typeof document !== "undefined") document.documentElement.lang = lng;
  if (i18n.language !== lng) await i18n.changeLanguage(lng);
}

/** 숫자·날짜 서식용 로캘 (Intl) */
export const intlLocale = (): string => currentLanguage();
