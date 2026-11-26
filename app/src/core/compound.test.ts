import { describe, expect, it } from "vitest";
import * as E from "./editor";
import { blockAt, boundaries, deletePiece, deletePieces, hasSplits, locate, mergeContiguous, mergePieces, pieceKey, removeRange, splitAt, trimPiece } from "./compound";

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

