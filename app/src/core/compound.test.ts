import { describe, expect, it } from "vitest";
import * as E from "./editor";
import { blockAt, boundaries, compoundAll, effectiveMode, deletePiece, deletePieces, hasSplits, locate, makeCompound, mergeContiguous, mergePieces, moveUnit, pieceKey, removeRange, removeUnit, splitAt, trimPiece, unitName, units } from "./compound";

// 파일 3개(각 100초, 60초, 80초)를 이어 붙인 합친 타임라인 = 240초
const base = () => {
  let c = E.addClip([], { path: "/a.mp4", duration: 100 }, "a");
  c = E.addClip(c, { path: "/b.mp4", duration: 60 }, "b");
  return E.addClip(c, { path: "/c.mp4", duration: 80 }, "c");
};
const total = (c: E.Clips) => E.timeline(c).total;

describe("컴파운드 방식 편집 (합친 타임라인에서 자르기)", () => {
  it("합친 타임라인 시간 → 원본 위치", () => {
    expect(locate(base(), 30)).toEqual({ clipId: "a", source: 30 });
    expect(locate(base(), 130)).toEqual({ clipId: "b", source: 30 });
    expect(locate(base(), 239)).toEqual({ clipId: "c", source: 79 });
  });

  it("한 파일 안의 범위 제거", () => {
    const c = removeRange(base(), 10, 20);
    expect(c[0].segments).toEqual([{ start: 0, end: 10 }, { start: 20, end: 100 }]);
    expect(total(c)).toBe(230);
  });

  it("파일 경계를 넘는 범위 제거 (a 끝 10초 + b 앞 10초)", () => {
    const c = removeRange(base(), 90, 110);
    expect(c[0].segments).toEqual([{ start: 0, end: 90 }]);
    expect(c[1].segments).toEqual([{ start: 10, end: 60 }]);
    expect(total(c)).toBe(220);
  });

  it("파일 하나를 통째로 덮는 범위는 그 파일을 빼고 앞뒤를 자른다", () => {
    const c = removeRange(base(), 95, 165); // a 마지막 5초 + b 전체 + c 앞 5초
    expect(c.map((x) => x.id)).toEqual(["a", "c"]);
    expect(c[1].segments).toEqual([{ start: 5, end: 80 }]);
    expect(total(c)).toBe(170);
  });

  it("잘라낸 결과(다시 합친 타임라인) 위에서 또 자르기 — 반복 컴파운드", () => {
    let c = removeRange(base(), 10, 20); // 1차: a 10~20 제거 → 합친 길이 230
    c = removeRange(c, 85, 95); // 2차 기준 85~95 = a 원본 95~100 + b 원본 0~5
    expect(c[0].segments).toEqual([{ start: 0, end: 10 }, { start: 20, end: 95 }]);
    expect(c[1].segments).toEqual([{ start: 5, end: 60 }]);
    expect(total(c)).toBe(220);
    // 결과는 그대로 인코딩 명령으로 변환 가능 (클립별 남길 구간)
    expect(E.timeline(c).blocks.map((b) => [b.clipId, b.start, b.end])).toEqual([
      ["a", 0, 10], ["a", 20, 95], ["b", 5, 60], ["c", 0, 80],
    ]);
  });

  it("블록 찾기와 경계 표시 (파일 경계 / 같은 파일 안의 잘린 자리)", () => {
    const c = removeRange(base(), 10, 20);
    const { blocks } = E.timeline(c);
    expect(blockAt(blocks, 0)).toBe(0);
    expect(blockAt(blocks, 10)).toBe(1); // a 원본 20초부터
    expect(blockAt(blocks, 95)).toBe(2); // b
    expect(blockAt(blocks, 9999)).toBe(blocks.length - 1);
    expect(boundaries(blocks)).toEqual([
      { at: 10, kind: "cut" },
      { at: 90, kind: "file" },
      { at: 150, kind: "file" },
    ]);
  });

  it("가위로 두 번 자르고 가운데 조각을 지우면 앞뒤가 붙는다 (파일 안)", () => {
    let c = splitAt(base(), 30);
    c = splitAt(c, 50);
    expect(c[0].segments).toEqual([{ start: 0, end: 30 }, { start: 30, end: 50 }, { start: 50, end: 100 }]);
    expect(boundaries(E.timeline(c).blocks).slice(0, 2).map((b) => b.kind)).toEqual(["split", "split"]);
    expect(total(c)).toBe(240); // 자르기만으로는 길이가 변하지 않는다
    c = deletePiece(c, "a", 1);
    expect(c[0].segments).toEqual([{ start: 0, end: 30 }, { start: 50, end: 100 }]);
    expect(total(c)).toBe(220);
    expect(locate(c, 30)).toEqual({ clipId: "a", source: 50 }); // 지운 자리에서 바로 이어짐
  });

  it("파일 경계를 넘는 부분: 양쪽 파일을 각각 자르고 조각 두 개를 지운다", () => {
    let c = splitAt(base(), 90); // a 90초
    c = splitAt(c, 110); // b 10초
    const blocks = E.timeline(c).blocks;
    expect(blocks.map((b) => [b.clipId, b.start, b.end])).toEqual([["a", 0, 90], ["a", 90, 100], ["b", 0, 10], ["b", 10, 60], ["c", 0, 80]]);
    c = deletePiece(c, "a", 1);
    c = deletePiece(c, "b", 0);
    expect(total(c)).toBe(220);
  });

  it("자르기 위치가 경계에 너무 가까우면 무시, 전체 파일 조각을 지우면 파일이 빠진다", () => {
    expect(splitAt(base(), 100)).toEqual(base()); // 정확히 파일 경계
    expect(splitAt(base(), 100.01)).toEqual(base());
    const c = deletePiece(base(), "b", null);
    expect(c.map((x) => x.id)).toEqual(["a", "c"]);
    // 마지막 조각을 지우면 '전체 사용'으로 돌아가지 않고 파일이 빠진다
    const d = deletePiece(splitAt(base(), 5), "a", 0);
    expect(deletePiece(d, "a", 0).map((x) => x.id)).toEqual(["b", "c"]);
  });

  it("합치기(컴파운드): 나뉜 조각은 합치고, 지워서 생긴 틈은 유지", () => {
    let c = splitAt(splitAt(splitAt(base(), 30), 50), 70);
    c = deletePiece(c, "a", 1); // 30~50 삭제 → [0,30] [50,70] [70,100]
    expect(hasSplits(c)).toBe(true);
    const m = mergeContiguous(c);
    expect(m[0].segments).toEqual([{ start: 0, end: 30 }, { start: 50, end: 100 }]);
    expect(hasSplits(m)).toBe(false);
    expect(total(m)).toBe(total(c));
    expect(mergeContiguous(m)).toBe(m); // 바뀔 것이 없으면 같은 객체 (실행 취소 기록 안 남김)
  });

  it("여러 조각 한 번에 삭제 (같은 파일 여러 조각 포함)", () => {
    const c = splitAt(splitAt(splitAt(base(), 20), 40), 120); // a: 0-20,20-40,40-100 / b: 0-20,20-60
    const keys = E.timeline(c).blocks.filter((_, i) => i === 1 || i === 3).map(pieceKey); // a 20-40, b 0-20
    const d = deletePieces(c, keys);
    expect(d[0].segments).toEqual([{ start: 0, end: 20 }, { start: 40, end: 100 }]);
    expect(d[1].segments).toEqual([{ start: 20, end: 60 }]);
    expect(total(d)).toBe(200);
    // 전체 파일 조각(나뉘지 않은 c)을 지우면 파일이 빠진다
    expect(deletePieces(base(), [pieceKey(E.timeline(base()).blocks[2])]).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("선택한 조각들만 합치기 — 선택하지 않은 분할은 그대로", () => {
    const c = splitAt(splitAt(splitAt(base(), 20), 40), 60); // a: 0-20, 20-40, 40-60, 60-100
    const bl = E.timeline(c).blocks;
    const m = mergePieces(c, [bl[0], bl[1]].map(pieceKey)); // 0-20 + 20-40만 합침
    expect(m[0].segments).toEqual([{ start: 0, end: 40 }, { start: 40, end: 60 }, { start: 60, end: 100 }]);
    expect(mergePieces(c, [pieceKey(bl[0])])).toBe(c); // 하나만 선택하면 바뀔 것 없음
  });

  it("조각 다듬기: 이웃 조각과 겹치지 않게 제한", () => {
    const c = splitAt(base(), 50); // a: 0-50, 50-100
    const bl = E.timeline(c).blocks;
    const t1 = trimPiece(c, pieceKey(bl[0]), 5, 70); // 끝을 70까지 늘리려 하지만 다음 조각(50~)에서 막힘
    expect(t1[0].segments).toEqual([{ start: 5, end: 50 }, { start: 50, end: 100 }]);
    const t2 = trimPiece(base(), pieceKey(E.timeline(base()).blocks[1]), 10, 30); // 나뉘지 않은 b → 10~30
    expect(t2[1].segments).toEqual([{ start: 10, end: 30 }]);
    expect(trimPiece(c, pieceKey(bl[0]), 10, 10.01)).toBe(c);
  });
});


describe("컴파운드 클립 (하나의 단위)", () => {
  let seq = 0;
  const nid = () => `n${++seq}`;
  const keysOf = (c: E.Clips, from: number, to: number) => E.timeline(c).blocks.slice(from, to + 1).map(pieceKey);

  it("파일 경계를 넘는 조각들 → 한 컴파운드, 일부만 들어간 파일은 항목이 나뉨", () => {
    // a를 50초에서 나누고 a 뒷부분 + b를 컴파운드로
    const s = splitAt(base(), 50);
    const r = makeCompound(s, keysOf(s, 1, 2), nid) as E.Clips;
    expect(typeof r).not.toBe("string");
    expect(r.map((c) => [c.path, c.compound ?? null, c.segments])).toEqual([
      ["/a.mp4", null, [{ start: 0, end: 50 }]],
      ["/a.mp4", r[1].compound, [{ start: 50, end: 100 }]],
      ["/b.mp4", r[1].compound, []],
      ["/c.mp4", null, []],
    ]);
    expect(r[1].compound).toBe(r[2].compound);
    expect(total(r)).toBe(240);
    const us = units(r);
    expect(us.map((u) => unitName(r, u))).toEqual(["a.mp4", "컴파운드 1", "c.mp4"]);
  });

  it("떨어진 조각은 묶지 않는다", () => {
    const b = base();
    expect(makeCompound(b, [...keysOf(b, 0, 0), ...keysOf(b, 2, 2)], nid)).toMatch(/떨어져/);
  });

  it("컴파운드 안에서 자르고 지워도 같은 컴파운드, 다시 합치면 나뉜 조각이 붙는다", () => {
    let c = compoundAll(base(), nid);
    const id = c[0].compound!;
    expect(units(c)).toHaveLength(1);
    c = splitAt(c, 20);
    c = splitAt(c, 30);
    c = deletePieces(c, keysOf(c, 1, 1)); // 20~30 삭제
    expect(units(c)).toHaveLength(1);
    expect(c.every((x) => x.compound === id)).toBe(true);
    c = splitAt(c, 100); // 남은 a 뒤쪽 안에서 나누기
    expect(hasSplits(c)).toBe(true);
    c = compoundAll(c, nid);
    expect(c[0].segments).toEqual([{ start: 0, end: 20 }, { start: 30, end: 100 }]);
    expect(c[0].compound).toBe(id);
  });

  it("컴파운드 일부를 골라도 컴파운드 전체가 들어간다", () => {
    const b = base();
    const c1 = makeCompound(b, keysOf(b, 0, 1), nid) as E.Clips; // a+b
    const c2 = makeCompound(c1, keysOf(c1, 1, 2), nid) as E.Clips; // b(컴파운드 일부)+c
    expect(units(c2)).toHaveLength(1);
    expect(c2.every((x) => x.compound === c1[0].compound)).toBe(true);
  });

  it("컴파운드를 빼면 나뉘었던 같은 파일의 남은 항목끼리 다시 하나로", () => {
    // a 앞(0~50) | 컴파운드(a 50~100 + b) | a는 더 없음 → 여기선 c 앞뒤로 a 조각이 붙는 경우를 만든다
    const s = splitAt(splitAt(base(), 30), 60); // a: 0~30, 30~60, 60~100
    const r = makeCompound(s, keysOf(s, 1, 1), nid) as E.Clips; // a 30~60만 컴파운드
    expect(r.map((c) => c.compound ? "K" : c.path)).toEqual(["/a.mp4", "K", "/a.mp4", "/b.mp4", "/c.mp4"]);
    const d = removeUnit(r, r[1].compound!);
    expect(d.map((c) => c.path)).toEqual(["/a.mp4", "/b.mp4", "/c.mp4"]);
    expect(d[0].segments).toEqual([{ start: 0, end: 30 }, { start: 60, end: 100 }]);
  });

  it("옮기기·빼기는 단위로", () => {
    const b = base();
    const r = makeCompound(b, keysOf(b, 0, 1), nid) as E.Clips; // [컴파운드(a,b), c]
    const m = moveUnit(r, "c", -1);
    expect(m.map((c) => c.path)).toEqual(["/c.mp4", "/a.mp4", "/b.mp4"]);
    expect(removeUnit(r, r[0].compound!).map((c) => c.path)).toEqual(["/c.mp4"]);
  });

  it("색 지정은 컴파운드 전체에 하나", () => {
    const b = base();
    const r = makeCompound(b, keysOf(b, 0, 1), nid) as E.Clips;
    const s = E.setClipStyle(r, r[1].id, "vivid");
    expect(s.map((c) => c.colorStyle)).toEqual(["vivid", "vivid", undefined]);
    // 구성원의 지정이 서로 다르면 묶을 때 프로젝트 설정으로
    const mixed = E.setClipStyle(E.setClipStyle(base(), "a", "night"), "b", "vivid");
    const r2 = makeCompound(mixed, keysOf(mixed, 0, 1), nid) as E.Clips;
    expect(r2.slice(0, 2).map((c) => c.colorStyle)).toEqual([undefined, undefined]);
  });

  it("다시 연결은 같은 파일의 나뉜 항목 모두에", () => {
    const s = splitAt(base(), 50);
    const r = makeCompound(s, keysOf(s, 1, 2), nid) as E.Clips;
    const rl = E.relinkClip(r, r[0].id, { path: "/a2.mp4", duration: 100 });
    expect(rl.filter((c) => c.path === "/a2.mp4")).toHaveLength(2);
  });
});

describe("결과 방식", () => {
  const two = E.addClip(E.addClip([], { path: "/v/a.mp4", duration: 10 }, "a"), { path: "/v/b.mp4", duration: 10 }, "b");
  it("클립이 둘 이상일 때만 클립마다 따로", () => {
    expect(effectiveMode(two, "each")).toBe("each");
    expect(effectiveMode(two, "join")).toBe("join");
    expect(effectiveMode(two.slice(0, 1), "each")).toBe("join");
  });
  it("컴파운드 하나로 묶이면 클립 하나로 본다", () => {
    const one = makeCompound(two, E.timeline(two).blocks.map(pieceKey), () => "k");
    if (typeof one === "string") throw new Error(one);
    expect(units(one)).toHaveLength(1);
    expect(effectiveMode(one, "each")).toBe("join");
  });
});
