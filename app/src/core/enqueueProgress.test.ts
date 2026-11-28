import { describe, expect, it } from "vitest";
import * as EP from "./enqueueProgress";

describe("큐에 넣는 중 진행", () => {
  it("단계: 예정을 알리고, 시작하면 앞 단계가 끝나고, 예정에 없던 기다림은 예정 앞에 끼운다", () => {
    let p = EP.begin(0);
    p = EP.start(p, { id: "target" }, 0);
    p = EP.plan(p, [{ id: "probeSingle", len: 8 }, { id: "probeSplit", n: 2, len: 8 }, { id: "writeCheck" }]);
    p = EP.plan(p, [{ id: "probeSingle", len: 8 }]); // 이미 있으면 다시 붙이지 않는다
    expect(p.steps.map((s) => s.id)).toEqual(["target", "probeSingle", "probeSplit", "writeCheck"]);
    p = EP.start(p, { id: "waitMeasure" }, 100);
    expect(p.steps.map((s) => s.id)).toEqual(["target", "waitMeasure", "probeSingle", "probeSplit", "writeCheck"]);
    expect(p.steps[0].endedAt).toBe(100);
    p = EP.start(p, { id: "probeSingle", len: 8 }, 20_100);
    expect(EP.current(p)?.id).toBe("probeSingle");
    expect(p.steps[1]).toMatchObject({ startedAt: 100, endedAt: 20_100 });
  });

  it("진행률·남은 시간: 처리한 영상 길이로, 조금 진행된 뒤부터 어림한다", () => {
    let p = EP.start(EP.begin(0), { id: "probeSingle", len: 8 }, 0);
    expect(EP.remainingSec(EP.current(p)!, 1000)).toBeNull();
    p = EP.tick(p, 2);
    p = EP.tick(p, 1); // 뒤로 가지 않는다
    const c = EP.current(p)!;
    expect(EP.fraction(c)).toBe(0.25);
    expect(EP.remainingSec(c, 2000)).toBeCloseTo(6);
    // 진행 정보가 없는 단계는 진행률 없음
    const w = EP.start(p, { id: "writeCheck" }, 3000);
    expect(EP.fraction(EP.current(w)!)).toBeNull();
    expect(EP.tick(w, 5)).toBe(w);
  });

  it("끝: 거치지 않은 예정 단계는 지우고, 취소는 큐에 넣는 중·고르는 중이 아닐 때만", () => {
    let p = EP.start(EP.begin(0), { id: "target" }, 0);
    p = EP.plan(p, [{ id: "decodeCheck", len: 4 }, { id: "readCheck" }, { id: "writeCheck" }]);
    p = EP.start(p, { id: "decodeCheck", len: 4 }, 10);
    expect(EP.cancellable(p)).toBe(true);
    p = EP.start(p, { id: "add" }, 2000);
    expect(EP.cancellable(p)).toBe(false);
    const done = EP.finish(p, "done", 2100);
    expect(done.steps.map((s) => s.id)).toEqual(["target", "decodeCheck", "add"]);
    expect(done.steps.every((s) => s.endedAt !== undefined)).toBe(true);
    expect(EP.cancellable(done)).toBe(false);
    expect(EP.cancellable(EP.start(EP.begin(0), { id: "choose" }, 0))).toBe(false);
  });

  it("취소하면 기다리던 것을 두고 바로 끝난다", async () => {
    let abort!: (e: Error) => void;
    const aborted = new Promise<never>((_, rej) => (abort = rej));
    const ctl: EP.EnqueueCtl = { step() {}, plan() {}, cancelled: false, aborted };
    const slow = new Promise<number>(() => {});
    const r = EP.unlessCancelled(ctl, slow);
    abort(new EP.Cancelled());
    await expect(r).rejects.toBeInstanceOf(EP.Cancelled);
    await expect(EP.unlessCancelled(EP.NO_CTL, Promise.resolve(3))).resolves.toBe(3);
  });
});
