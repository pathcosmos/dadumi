import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, SETTING_CHOICES, type UiSettings } from "./editor";

// 에이전트용 문서의 JSON 스키마(docs/dadumi-project.schema.json)가 코드와 어긋나지 않게
const schema = JSON.parse(readFileSync(new URL("../../../docs/dadumi-project.schema.json", import.meta.url), "utf8"));
const props: Record<string, { default?: unknown; enum?: unknown[] }> = schema.$defs.settings.properties;

describe("프로젝트 파일 JSON 스키마", () => {
  it("설정 키가 코드의 설정과 같다", () => {
    expect(Object.keys(props).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  });
  it("기본값이 코드와 같다", () => {
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof UiSettings)[]) expect(props[k].default, k).toEqual(DEFAULT_SETTINGS[k]);
  });
  it("고를 수 있는 값이 코드와 같다", () => {
    for (const [k, choices] of Object.entries(SETTING_CHOICES)) expect([...(props[k].enum ?? [])].sort(), k).toEqual([...choices!].sort());
  });
});
