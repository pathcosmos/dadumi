import { describe, expect, it } from "vitest";
import { installProblem, noteLines, pickNotes, progressText } from "./update";

describe("릴리스 노트 고르기", () => {
  const raw = { notes: "English fallback", notes_i18n: { ko: "한국어 노트", en: "English notes", "zh-Hans": "简体" } };

  it("지금 언어가 있으면 그 언어", () => {
    expect(pickNotes(raw, "ko", raw.notes)).toBe("한국어 노트");
  });
  it("번체가 없으면 간체, 그다음 영어", () => {
    expect(pickNotes(raw, "zh-Hant", raw.notes)).toBe("简体");
    expect(pickNotes(raw, "ja", raw.notes)).toBe("English notes");
  });
  it("notes_i18n이 없거나 이상하면 notes", () => {
    expect(pickNotes({ notes: "x" }, "ko", "x")).toBe("x");
    expect(pickNotes({ notes_i18n: "broken" }, "ko", "y")).toBe("y");
    expect(pickNotes(null, "ko")).toBe("");
  });
});

describe("노트 줄", () => {
  it("굵게·코드·링크 표시를 떼고 목록·제목을 나눈다", () => {
    const md = "Dadumi 0.2.0 adds updates.\n\n**Changes**\n- **Auto update**: checks `latest.json`.\n- See [the page](https://x).";
    expect(noteLines(md)).toEqual([
      { kind: "text", text: "Dadumi 0.2.0 adds updates." },
      { kind: "head", text: "Changes" },
      { kind: "item", text: "Auto update: checks latest.json." },
      { kind: "item", text: "See the page." },
    ]);
  });
});

describe("진행 표시와 실패 이유", () => {
  it("MB 단위", () => {
    expect(progressText(12_300_000, 48_000_000)).toBe("12.3 / 48.0 MB");
    expect(progressText(1_000_000, null)).toBe("1.0 MB");
  });
  it("앱 위치 때문에 못 바꾸는 경우를 가려낸다", () => {
    expect(installProblem("Read-only file system (os error 30)")).toBe("readOnly");
    expect(installProblem("Permission denied (os error 13)")).toBe("permission");
    expect(installProblem("signature verification failed")).toBe(null);
  });
});
