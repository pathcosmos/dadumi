import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "./editor";
import { deletePreset, parsePresets, savePreset } from "./presets";

const p = (name: string, mbps = 40) => ({ name, settings: { ...DEFAULT_SETTINGS, videoBitrateMbps: mbps }, music: [] });

describe("presets", () => {
  it("같은 이름은 덮어쓰고 이름은 trim", () => {
    let l = savePreset([], p("  A "));
    l = savePreset(l, p("A", 10));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ name: "A", settings: { videoBitrateMbps: 10 } });
  });
  it("빈 이름은 거부", () => expect(() => savePreset([], p("  "))).toThrow());
  it("삭제", () => expect(deletePreset([p("A"), p("B")], "A").map((x) => x.name)).toEqual(["B"]));
  it("손상된 저장값은 빈 목록, 형식이 틀린 항목은 제외", () => {
    expect(parsePresets("{bad")).toEqual([]);
    expect(parsePresets(null)).toEqual([]);
    expect(parsePresets(JSON.stringify([p("ok"), { name: 1 }]))).toHaveLength(1);
  });
});
