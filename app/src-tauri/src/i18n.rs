//! 다국어: 메뉴·오류·점검 문구. 문구는 화면과 같은 카탈로그(src/locales/<언어>/native.json)를 쓴다.
//! 문법은 i18next JSON v4와 같다: {{이름}} 자리표시자, 키_one/키_other 같은 복수형 접미사.
//! 언어 결정은 여기(Rust)가 기준이다: 설정 파일("auto" 또는 언어 코드) → auto면 macOS 선호 언어.

use serde::Serialize;
use serde_json::Value;
use std::sync::{OnceLock, RwLock};

/// 지원 언어: 코드와 그 언어로 쓴 이름 (src/i18n/index.ts의 LANGUAGES와 같은 순서·내용)
pub const LANGUAGES: [(&str, &str); 16] = [
    ("ko", "한국어"),
    ("en", "English"),
    ("ja", "日本語"),
    ("zh-Hans", "简体中文"),
    ("zh-Hant", "繁體中文"),
    ("es", "Español"),
    ("fr", "Français"),
    ("de", "Deutsch"),
    ("pt-BR", "Português (Brasil)"),
    ("it", "Italiano"),
    ("ru", "Русский"),
    ("pl", "Polski"),
    ("nl", "Nederlands"),
    ("vi", "Tiếng Việt"),
    ("th", "ไทย"),
    ("id", "Bahasa Indonesia"),
];
/// 설정이 없을 때(첫 실행 전, 테스트)의 언어
pub const DEFAULT_LANGUAGE: &str = "ko";
/// macOS 언어가 지원 목록에 없을 때
pub const FALLBACK_LANGUAGE: &str = "en";

macro_rules! catalogs {
    ($($code:literal),* $(,)?) => {
        [$(($code, include_str!(concat!("../../src/locales/", $code, "/native.json")))),*]
    };
}
const SOURCES: [(&str, &str); 16] =
    catalogs!("ko", "en", "ja", "zh-Hans", "zh-Hant", "es", "fr", "de", "pt-BR", "it", "ru", "pl", "nl", "vi", "th", "id");

fn catalog(lng: &str) -> Option<&'static Value> {
    static PARSED: OnceLock<Vec<(&'static str, Value)>> = OnceLock::new();
    let all = PARSED.get_or_init(|| {
        SOURCES
            .iter()
            .map(|(code, src)| (*code, serde_json::from_str(src).unwrap_or_else(|e| panic!("locales/{code}/native.json: {e}"))))
            .collect()
    });
    all.iter().find(|(c, _)| *c == lng).map(|(_, v)| v)
}

/// 지금 언어 (설정을 읽기 전·테스트에서는 한국어)
static CURRENT: RwLock<&'static str> = RwLock::new(DEFAULT_LANGUAGE);

pub fn current() -> &'static str {
    *CURRENT.read().unwrap()
}

/// 지원 언어 코드면 그 정적 문자열
pub fn supported(code: &str) -> Option<&'static str> {
    LANGUAGES.iter().map(|(c, _)| *c).find(|c| *c == code)
}

pub fn set_current(lng: &str) {
    if let Some(l) = supported(lng) {
        *CURRENT.write().unwrap() = l;
    }
}

/// 조회 순서: 지금 언어 → (번체면 간체) → 영어 → 한국어
fn chain(lng: &str) -> Vec<&str> {
    let mut v = vec![lng];
    if lng == "zh-Hant" {
        v.push("zh-Hans");
    }
    for l in [FALLBACK_LANGUAGE, DEFAULT_LANGUAGE] {
        if !v.contains(&l) {
            v.push(l);
        }
    }
    v
}

fn lookup(lng: &str, key: &str) -> Option<&'static str> {
    let mut v = catalog(lng)?;
    for part in key.split('.') {
        v = v.get(part)?;
    }
    v.as_str().filter(|s| !s.is_empty())
}

fn interpolate(s: &str, vars: &[(&str, &str)]) -> String {
    let mut out = s.to_string();
    for (k, val) in vars {
        out = out.replace(&format!("{{{{{k}}}}}", k = k), val);
    }
    out
}

fn tr_in(lng: &str, key: &str, vars: &[(&str, &str)]) -> String {
    match chain(lng).into_iter().find_map(|l| lookup(l, key)) {
        Some(s) => interpolate(s, vars),
        None => key.to_string(),
    }
}

/// 문구 번역: tr("error.noFolder", &[]), tr("error.notWritable", &[("error", &e)])
pub fn tr(key: &str, vars: &[(&str, &str)]) -> String {
    tr_in(current(), key, vars)
}

/// CLDR 복수형 범주 (정수만): 지원 16개 언어용
pub fn plural_category(lng: &str, n: u64) -> &'static str {
    let (m10, m100) = (n % 10, n % 100);
    match lng {
        "ko" | "ja" | "zh-Hans" | "zh-Hant" | "vi" | "th" | "id" => "other",
        "fr" | "pt-BR" => {
            if n <= 1 {
                "one"
            } else {
                "other"
            }
        }
        "ru" => {
            if m10 == 1 && m100 != 11 {
                "one"
            } else if (2..=4).contains(&m10) && !(12..=14).contains(&m100) {
                "few"
            } else {
                "many"
            }
        }
        "pl" => {
            if n == 1 {
                "one"
            } else if (2..=4).contains(&m10) && !(12..=14).contains(&m100) {
                "few"
            } else {
                "many"
            }
        }
        _ => {
            if n == 1 {
                "one"
            } else {
                "other"
            }
        }
    }
}

fn tr_n_in(lng: &str, key: &str, n: u64, vars: &[(&str, &str)]) -> String {
    let count = n.to_string();
    let mut all: Vec<(&str, &str)> = vec![("count", &count)];
    all.extend_from_slice(vars);
    for l in chain(lng) {
        let k = format!("{key}_{}", plural_category(l, n));
        if let Some(s) = lookup(l, &k).or_else(|| lookup(l, &format!("{key}_other"))).or_else(|| lookup(l, key)) {
            return interpolate(s, &all);
        }
    }
    key.to_string()
}

/// 개수가 들어간 문구 (키_one/키_other …). 지금은 native 문구에 개수가 없어 쓰는 곳이 없다
#[allow(dead_code)]
pub fn tr_n(key: &str, n: u64, vars: &[(&str, &str)]) -> String {
    tr_n_in(current(), key, n, vars)
}

/// macOS 선호 언어 목록에서 지원 언어 고르기 (src/i18n/index.ts resolveLanguage와 같은 규칙)
pub fn resolve(preferred: &[String]) -> &'static str {
    for raw in preferred {
        let tag = raw.replace('_', "-");
        if let Some(l) = LANGUAGES.iter().map(|(c, _)| *c).find(|c| c.eq_ignore_ascii_case(&tag)) {
            return l;
        }
        let mut parts = tag.split('-');
        let base = parts.next().unwrap_or("").to_ascii_lowercase();
        let rest: Vec<String> = parts.map(|p| p.to_ascii_lowercase()).collect();
        match base.as_str() {
            "zh" => {
                let hant = rest.iter().any(|r| r == "hant" || r == "tw" || r == "hk" || r == "mo");
                return if hant { "zh-Hant" } else { "zh-Hans" };
            }
            "pt" => return "pt-BR",
            "in" => return "id",
            _ => {}
        }
        if let Some(l) = LANGUAGES.iter().map(|(c, _)| *c).find(|c| c.eq_ignore_ascii_case(&base)) {
            return l;
        }
    }
    FALLBACK_LANGUAGE
}

/// macOS 선호 언어 (시스템 설정 > 일반 > 언어 및 지역 순서)
pub fn system_languages() -> Vec<String> {
    #[cfg(target_os = "macos")]
    {
        objc2_foundation::NSLocale::preferredLanguages().iter().map(|s| s.to_string()).collect()
    }
    #[cfg(not(target_os = "macos"))]
    {
        std::env::var("LANG").ok().map(|l| vec![l.split('.').next().unwrap_or("").to_string()]).unwrap_or_default()
    }
}

/// 화면에 알려 주는 언어 상태: pref = "auto" 또는 코드, lng = 실제로 쓰는 언어, system = macOS 선호 언어
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct LanguageInfo {
    pub pref: String,
    pub lng: String,
    pub system: Vec<String>,
}

/// 설정 문자열을 정리: 지원 언어 코드나 "auto"만, 나머지는 "auto"
pub fn normalize_pref(s: &str) -> Option<&'static str> {
    let s = s.trim();
    if s == "auto" {
        Some("auto")
    } else {
        supported(s)
    }
}

pub fn resolve_pref(pref: &str, system: &[String]) -> &'static str {
    match normalize_pref(pref) {
        Some("auto") | None => resolve(system),
        Some(l) => l,
    }
}

/// 설정 파일 (앱 설정 폴더의 `language`)
pub fn read_pref(path: &std::path::Path) -> &'static str {
    std::fs::read_to_string(path).ok().and_then(|s| normalize_pref(&s)).unwrap_or("auto")
}

pub fn write_pref(path: &std::path::Path, pref: &str) -> std::io::Result<()> {
    if let Some(d) = path.parent() {
        std::fs::create_dir_all(d)?;
    }
    std::fs::write(path, pref)
}

/// 설정을 적용하고 상태를 돌려준다
pub fn apply(pref: &str) -> LanguageInfo {
    let system = system_languages();
    let pref = normalize_pref(pref).unwrap_or("auto");
    let lng = resolve_pref(pref, &system);
    set_current(lng);
    LanguageInfo { pref: pref.to_string(), lng: lng.to_string(), system }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn resolve_rules() {
        assert_eq!(resolve(&v(&["ko-KR"])), "ko");
        assert_eq!(resolve(&v(&["en-US", "ko-KR"])), "en");
        assert_eq!(resolve(&v(&["zh-Hant-TW"])), "zh-Hant");
        assert_eq!(resolve(&v(&["zh-HK"])), "zh-Hant");
        assert_eq!(resolve(&v(&["zh-Hans-CN"])), "zh-Hans");
        assert_eq!(resolve(&v(&["zh"])), "zh-Hans");
        assert_eq!(resolve(&v(&["pt-PT"])), "pt-BR");
        assert_eq!(resolve(&v(&["pt_BR"])), "pt-BR");
        assert_eq!(resolve(&v(&["in-ID"])), "id");
        assert_eq!(resolve(&v(&["sv-SE", "de-AT"])), "de");
        assert_eq!(resolve(&v(&["sv-SE"])), "en");
        assert_eq!(resolve(&[]), "en");
    }

    #[test]
    fn prefs() {
        assert_eq!(normalize_pref(" en\n"), Some("en"));
        assert_eq!(normalize_pref("auto"), Some("auto"));
        assert_eq!(normalize_pref("xx"), None);
        assert_eq!(resolve_pref("auto", &v(&["ja-JP"])), "ja");
        assert_eq!(resolve_pref("fr", &v(&["ja-JP"])), "fr");
        assert_eq!(resolve_pref("bogus", &v(&["ja-JP"])), "ja");
        let p = std::env::temp_dir().join(format!("dadumi-lang-{}", std::process::id())).join("language");
        assert_eq!(read_pref(&p), "auto");
        write_pref(&p, "de").unwrap();
        assert_eq!(read_pref(&p), "de");
        std::fs::write(&p, "nonsense").unwrap();
        assert_eq!(read_pref(&p), "auto");
        let _ = std::fs::remove_dir_all(p.parent().unwrap());
    }

    #[test]
    fn plural_rules() {
        assert_eq!(plural_category("en", 1), "one");
        assert_eq!(plural_category("en", 0), "other");
        assert_eq!(plural_category("en", 2), "other");
        assert_eq!(plural_category("fr", 0), "one");
        assert_eq!(plural_category("fr", 1), "one");
        assert_eq!(plural_category("fr", 2), "other");
        assert_eq!(plural_category("ko", 1), "other");
        assert_eq!(plural_category("ja", 1), "other");
        for (n, c) in [(1, "one"), (21, "one"), (11, "many"), (2, "few"), (24, "few"), (12, "many"), (5, "many"), (0, "many")] {
            assert_eq!(plural_category("ru", n), c, "ru {n}");
        }
        for (n, c) in [(1, "one"), (21, "many"), (2, "few"), (22, "few"), (12, "many"), (5, "many")] {
            assert_eq!(plural_category("pl", n), c, "pl {n}");
        }
    }

    #[test]
    fn lookup_fallback_interpolation() {
        // 한국어 원문
        assert_eq!(tr_in("ko", "menu.file.title", &[]), "파일");
        assert_eq!(tr_in("ko", "error.notWritable", &[("error", "Permission denied")]), "쓸 수 없습니다: Permission denied");
        // 영어
        assert_eq!(tr_in("en", "menu.file.title", &[]), "File");
        // 번역이 아직 없는 언어 → 영어
        assert_eq!(chain("zh-Hant"), vec!["zh-Hant", "zh-Hans", "en", "ko"]);
        assert_eq!(chain("en"), vec!["en", "ko"]);
        // 없는 키는 키 그대로
        assert_eq!(tr_in("ko", "no.such.key", &[]), "no.such.key");
        // 자리표시자 여러 개, 없는 자리표시자는 그대로
        assert_eq!(interpolate("{{a}}-{{b}}-{{a}} {{c}}", &[("a", "1"), ("b", "2")]), "1-2-1 {{c}}");
    }

    #[test]
    fn plural_lookup() {
        // 카탈로그 밖 가짜 키: 복수형이 없으면 키 그대로
        assert_eq!(tr_n_in("en", "no.such", 2, &[]), "no.such");
    }

    #[test]
    fn catalogs_parse_and_names_match_frontend() {
        for (code, _) in LANGUAGES {
            assert!(catalog(code).is_some(), "{code}");
        }
        let ts = include_str!("../../src/i18n/index.ts");
        for (code, name) in LANGUAGES {
            let quoted = if code.contains('-') { format!("\"{code}\": \"{name}\"") } else { format!("{code}: \"{name}\"") };
            assert!(ts.contains(&quoted), "index.ts LANGUAGES에 {quoted} 없음");
        }
    }

    /// lib.rs에 나오는 문구 키("menu.…", "error.…" 문자열)가 한국어·영어 카탈로그에 모두 있다.
    /// 카탈로그의 키가 모두 쓰이는지도 본다 (남은 키 = 지운 문구)
    #[test]
    fn keys_used_in_source_exist() {
        let src = include_str!("lib.rs");
        let mut used = std::collections::BTreeSet::new();
        let starts = src.match_indices("\"menu.").chain(src.match_indices("\"error.")).map(|(i, _)| i + 1);
        for i in starts {
            let part = src[i..].split('"').next().unwrap();
            if part.chars().all(|c| c.is_ascii_alphanumeric() || c == '.') {
                for lng in ["ko", "en"] {
                    assert!(lookup(lng, part).is_some(), "{lng}/native.json에 {part} 없음");
                }
                used.insert(part.to_string());
            }
        }
        fn leaves(v: &Value, pre: &str, out: &mut Vec<String>) {
            if let Some(o) = v.as_object() {
                for (k, x) in o {
                    leaves(x, &if pre.is_empty() { k.clone() } else { format!("{pre}.{k}") }, out);
                }
            } else {
                out.push(pre.to_string());
            }
        }
        let mut all = Vec::new();
        leaves(catalog("ko").unwrap(), "", &mut all);
        let unused: Vec<_> = all.iter().filter(|k| !used.contains(*k)).collect();
        assert!(unused.is_empty(), "lib.rs에서 안 쓰는 키: {unused:?}");
    }
}
