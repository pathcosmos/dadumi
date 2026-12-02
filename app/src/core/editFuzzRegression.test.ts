import { describe, expect, it } from "vitest";
import * as E from "./editor";
import * as C from "./compound";
import { violations } from "./editFuzzKit";

/** 퍼즈(시드 1 단계 47 등 13개 시드)에서 찾은 버그를 줄인 최소 재현 */
describe("퍼즈 회귀", () => {
  const base = () => {
    let c = E.addClip([], { path: "/v/a.mp4", duration: 10 }, "a");
    c = E.addClip(c, { path: "/v/b.mp4", duration: 10 }, "b");
    c = E.addClip(c, { path: "/v/c.mp4", duration: 10 }, "c");
    const r = C.makeCompound(c, E.timeline(c).blocks.slice(0, 2).map(C.pieceKey), () => "x");
    if (typeof r === "string") throw new Error(r);
    return r;
  };
  it("컴파운드 구성원을 moveClip해도 컴파운드가 흩어지지 않는다 (시드 1·단계 47)", () => {
    const c = base();
    expect(c.map((x) => x.compound ?? "-")).toEqual(["x", "x", "-"]);
    for (const [id, dir] of [["a", 1], ["b", 1], ["a", -1], ["b", -1], ["c", -1]] as const) {
      const m = E.moveClip(c, id, dir);
      expect(violations(m), `${id} ${dir}`).toEqual([]);
    }
    // 컴파운드 전체가 뒤로 가고, 항목 c가 앞으로 온다
    expect(E.moveClip(c, "b", 1).map((x) => x.id)).toEqual(["c", "a", "b"]);
    expect(E.moveClip(c, "c", -1).map((x) => x.id)).toEqual(["c", "a", "b"]);
  });
  it("컴파운드가 아닌 항목끼리는 그대로 한 칸씩 바뀐다", () => {
    let c = E.addClip([], { path: "/v/a.mp4", duration: 1 }, "a");
    c = E.addClip(c, { path: "/v/b.mp4", duration: 1 }, "b");
    expect(E.moveClip(c, "a", 1).map((x) => x.id)).toEqual(["b", "a"]);
    expect(E.moveClip(c, "a", -1)).toBe(c);
  });
});
