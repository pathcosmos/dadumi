import { describe, expect, it } from "vitest";
import { musicFit } from "./MusicPanel";

const m = (...ds: number[]) => ds.map((d, i) => ({ id: `m${i}`, path: `/m${i}.mp3`, name: `m${i}`, duration: d }));

describe("음악 길이 안내", () => {
  it("음악이 길면: 몇 번 곡이 어디서 잘리는지, 쓰이지 않는 곡, 페이드아웃", () => {
    const f = musicFit(m(100, 200, 50), 250, true, 3);
    expect(f.kind).toBe("long");
    expect(f.text).toContain("음악(합계 5:50.00)이 영상(4:10.00)보다 1:40.00 길어서, 영상이 끝나는 지점에서 잘립니다.");
    expect(f.text).toContain("2번 곡은 2:30.00까지 쓰고 끝 3초는 서서히 줄입니다.");
    expect(f.text).toContain("3번 곡은 쓰이지 않습니다.");
    expect(f.marks).toEqual({ 1: "2:30.00에서 잘림", 2: "사용 안 함" });
  });
  it("페이드아웃이 없으면 바로 끊긴다고, 곡 하나가 딱 맞게 잘리면 그 곡만", () => {
    const f = musicFit(m(8247), 2076, true, 0);
    expect(f.text).toContain("1번 곡은 34:36.00까지 쓰고 바로 끊깁니다.");
  });
  it("짧으면 반복 또는 무음 경고, 비어 있으면 안내 없음", () => {
    expect(musicFit(m(60), 150, true, 3).kind).toBe("repeat");
    expect(musicFit(m(60), 150, true, 3).text).toContain("3바퀴 반복");
    expect(musicFit(m(60), 150, false, 3).kind).toBe("short");
    expect(musicFit([], 150, true, 3)).toEqual({ kind: "none", text: "", marks: {}, order: "", cutPlay: null });
  });
});

describe("음악 무작위 순서 안내", () => {
  it("재생 순서를 보여 주고, 목록 순서일 때는 없다", () => {
    expect(musicFit(m(100, 100, 100), 250, true, 3).order).toBe("");
    const f = musicFit(m(100, 100, 100), 250, true, 3, 5);
    expect(f.order).toMatch(/^재생 순서: [1-3] → [1-3] → [1-3]$/);
  });
  it("반복할 때는 바퀴마다 새로 섞는다고 알린다", () => {
    expect(musicFit(m(60, 40), 230, true, 3, 5).text).toContain("바퀴마다 곡을 새로 섞어");
  });
});

describe("시작곡 안내", () => {
  it("목록 순서여도 시작곡이 있으면 재생 순서를 보여 준다", () => {
    const l = m(100, 100, 100).map((x, i) => (i === 2 ? { ...x, first: true } : x));
    expect(musicFit(l, 250, true, 3).order).toBe("재생 순서: 3 → 1 → 2");
  });
});

describe("잘리는 곳 듣기", () => {
  const song = (id: string, duration: number) => ({ id, name: `${id}.mp3`, path: `/m/${id}.mp3`, duration });
  it("길면 영상 끝에서 잘리는 곡과 지점", () => {
    expect(musicFit([song("a", 100), song("b", 80)], 150, true, 3).cutPlay).toEqual({ index: 1, from: 40, to: 50, fadeFrom: 47 });
  });
  it("짧고 반복하지 않으면 없음", () => {
    expect(musicFit([song("a", 60)], 150, false, 3).cutPlay).toBeNull();
  });
});
