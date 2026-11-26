import { describe, expect, it } from "vitest";
import { recommend, type SystemInfo } from "./recommend";

const mac = (o: Partial<SystemInfo> = {}): SystemInfo => ({ chip: "Apple M4 Max", cores: 16, memoryGb: 48, appleSilicon: true, hwHevc: true, hasVmaf: true, ...o });

describe("recommend", () => {
  it("하드웨어 HEVC + VMAF 가능 → 자동 화질", () => {
    const r = recommend(mac());
    expect(r.settings).toEqual({ encodeMode: "auto", codec: "hevc_videotoolbox" });
    expect(r.summary).toContain("Apple M4 Max");
    expect(r.summary).toContain("16코어");
  });
  it("VMAF 필터가 없으면 하드웨어 고정 비트레이트", () => {
    expect(recommend(mac({ hasVmaf: false })).settings.encodeMode).toBe("fixed");
  });
  it("하드웨어 인코더가 없으면 소프트웨어 2-pass", () => {
    const r = recommend(mac({ hwHevc: false, appleSilicon: false, chip: "Intel Core i7" }));
    expect(r.settings).toEqual({ encodeMode: "software", codec: "libx265" });
  });
});
