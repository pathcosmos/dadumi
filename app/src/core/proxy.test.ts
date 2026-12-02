import { describe, expect, it } from "vitest";
import { nextProxy, unplayable } from "./proxy";

describe("unplayable", () => {
  it("knows containers WebKit cannot open", () => {
    expect(unplayable("/Volumes/SD/PRIVATE/AVCHD/00001.MTS")).toBe(true);
    expect(unplayable("/a/b.mkv")).toBe(true);
    expect(unplayable("/a/b.MP4")).toBe(false);
    expect(unplayable("/a/b.mov")).toBe(false);
    expect(unplayable("/a/mkv")).toBe(false);
    expect(unplayable("/a.mkv/b")).toBe(false);
  });
});

describe("nextProxy", () => {
  it("takes unplayable files first, then timeline order, skipping done ones", () => {
    const done = new Set(["/a.mp4"]);
    expect(nextProxy(["/a.mp4", "/b.mp4", "/c.mts"], (p) => done.has(p))).toBe("/c.mts");
    done.add("/c.mts");
    expect(nextProxy(["/a.mp4", "/b.mp4", "/c.mts"], (p) => done.has(p))).toBe("/b.mp4");
    done.add("/b.mp4");
    expect(nextProxy(["/a.mp4", "/b.mp4", "/c.mts"], (p) => done.has(p))).toBeNull();
  });
});
