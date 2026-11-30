import { describe, expect, it } from "vitest";
import { allResources, currentLanguage, i18n, initialLanguage, NAMESPACES, resolveLanguage, SUPPORTED } from "./index";

/** 이름공간 파일 전부 (Rust 쪽 native 포함) */
const ALL_NS = [...NAMESPACES, "native"];
const res = allResources();
const ko = res.ko;

const PLURAL = /_(zero|one|two|few|many|other)$/;
/** 중첩 객체를 "a.b.c" 키로 편다 */
function flat(o: Record<string, unknown>, pre = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === "object") Object.assign(out, flat(v as Record<string, unknown>, key));
    else out[key] = v as string;
  }
  return out;
}
/** 복수형 접미사를 뗀 키별로: 값들 */
function grouped(o: Record<string, unknown>): Map<string, Map<string, string>> {
  const g = new Map<string, Map<string, string>>();
  for (const [k, v] of Object.entries(flat(o))) {
    const m = PLURAL.exec(k);
    const base = m ? k.slice(0, -m[0].length) : k;
    const form = m ? m[1] : "";
    if (!g.has(base)) g.set(base, new Map());
    g.get(base)!.set(form, v);
  }
  return g;
}
const placeholders = (s: string): string[] => [...new Set([...s.matchAll(/\{\{\s*([\w.]+)[^}]*\}\}/g)].map((m) => m[1]))].sort();
const nestings = (s: string): string[] => [...s.matchAll(/\$t\(([^)]+)\)/g)].map((m) => m[1]).sort();
const tags = (s: string): string[] => [...s.matchAll(/<\/?(\w+)>/g)].map((m) => m[0]).sort();

describe("카탈로그", () => {
  it("지원 언어마다 모든 이름공간 파일이 있다", () => {
    for (const lng of SUPPORTED) for (const ns of ALL_NS) expect(res[lng]?.[ns], `${lng}/${ns}.json`).toBeDefined();
  });

  it("한국어 카탈로그가 비어 있지 않다", () => {
    for (const ns of ALL_NS) expect(Object.keys(flat(ko[ns] ?? {})).length, ns).toBeGreaterThan(0);
  });

  for (const lng of SUPPORTED.filter((l) => l !== "ko")) {
    it(`${lng}: 키가 한국어와 같고, 자리표시자·태그가 맞고, 복수형이 다 있다`, () => {
      const cats = new Intl.PluralRules(lng).resolvedOptions().pluralCategories as string[];
      const problems: string[] = [];
      for (const ns of ALL_NS) {
        const src = grouped(ko[ns] ?? {});
        const dst = grouped(res[lng]?.[ns] ?? {});
        for (const [base, forms] of src) {
          const got = dst.get(base);
          if (!got) { problems.push(`${ns}:${base} 없음`); continue; }
          const plural = !forms.has("");
          if (plural) {
            for (const c of cats) if (!got.has(c)) problems.push(`${ns}:${base}_${c} 없음`);
          } else if (!got.has("")) problems.push(`${ns}:${base} 복수형이 아니어야 함`);
          // 자리표시자: 한국어의 모든 형태에 나온 것 = 번역의 모든 형태에 나온 것 (count는 복수형에서 생략 가능)
          const want = new Set([...forms.values()].flatMap(placeholders));
          const have = new Set([...got.values()].flatMap(placeholders));
          for (const p of want) if (!have.has(p) && !(plural && p === "count")) problems.push(`${ns}:${base} {{${p}}} 빠짐`);
          for (const p of have) if (!want.has(p) && !(plural && p === "count")) problems.push(`${ns}:${base} {{${p}}} 한국어에 없음`);
          const ref = [...forms.values()][0];
          for (const v of got.values()) {
            if (typeof v !== "string" || !v.trim()) problems.push(`${ns}:${base} 빈 값`);
            else {
              if (nestings(v).join() !== nestings(ref).join()) problems.push(`${ns}:${base} $t() 다름`);
              if (tags(v).join() !== tags(ref).join()) problems.push(`${ns}:${base} 태그 다름`);
            }
          }
        }
        for (const base of dst.keys()) if (!src.has(base)) problems.push(`${ns}:${base} 한국어에 없는 키`);
      }
      expect(problems).toEqual([]);
    });
  }

  it("한국어 자체도 자리표시자 문법이 깨지지 않았다", () => {
    for (const ns of ALL_NS)
      for (const [k, v] of Object.entries(flat(ko[ns] ?? {}))) {
        expect((v.match(/\{\{/g) ?? []).length, `${ns}:${k}`).toBe((v.match(/\}\}/g) ?? []).length);
      }
  });
});

describe("언어 고르기", () => {
  it("macOS 선호 언어에서 지원 언어를 고른다", () => {
    expect(resolveLanguage(["ko-KR"])).toBe("ko");
    expect(resolveLanguage(["en-US", "ko-KR"])).toBe("en");
    expect(resolveLanguage(["zh-Hant-TW"])).toBe("zh-Hant");
    expect(resolveLanguage(["zh-HK"])).toBe("zh-Hant");
    expect(resolveLanguage(["zh-Hans-CN"])).toBe("zh-Hans");
    expect(resolveLanguage(["zh"])).toBe("zh-Hans");
    expect(resolveLanguage(["pt-PT"])).toBe("pt-BR");
    expect(resolveLanguage(["pt_BR"])).toBe("pt-BR");
    expect(resolveLanguage(["sv-SE", "de-AT"])).toBe("de");
    expect(resolveLanguage(["sv-SE"])).toBe("en");
    expect(resolveLanguage([])).toBe("en");
  });

  it("첫 실행은 시스템 언어, 없으면 영어 (기억한 언어가 우선)", () => {
    expect(initialLanguage(null, ["ja-JP"], false)).toBe("ja");
    expect(initialLanguage(null, ["sv-SE"], false)).toBe("en");
    expect(initialLanguage(null, [], false)).toBe("en");
    expect(initialLanguage("de", ["ja-JP"], false)).toBe("de");
    expect(initialLanguage("xx", ["fr-FR"], false)).toBe("fr");
    expect(initialLanguage(null, ["ja-JP"], true)).toBe("ko");
  });

  it("테스트에서는 한국어가 기본이다", () => {
    expect(currentLanguage()).toBe("ko");
    expect(i18n.language).toBe("ko");
  });
});
