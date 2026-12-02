import { describe, expect, it } from "vitest";
import { failureKind } from "./errorHint";

/** 실제 ffmpeg 출력에서 가져온 문장 (e2e-fault.test.ts가 같은 상황을 실제로 만든다) */
describe("failureKind", () => {
  it("디스크 가득", () => {
    expect(failureKind("[out#0/mp4 @ 0x7a54c243c0] Error writing trailer: No space left on device")).toBe("diskFull");
    expect(failureKind("쓸 수 없습니다: No space left on device (os error 28)")).toBe("diskFull");
  });
  it("쓰기 권한 없음·읽기 전용", () => {
    expect(failureKind("[out#0/mp4 @ 0x1] Error opening output /x/a.mp4.part: Permission denied")).toBe("noWriteAccess");
    expect(failureKind("Read-only file system")).toBe("noWriteAccess");
  });
  it("입출력 오류 (외장 드라이브·SD카드·NAS)", () => {
    expect(failureKind("pipe:0: Input/output error")).toBe("ioError");
    expect(failureKind("Stale file handle")).toBe("ioError");
  });
  it("원본 없음", () => {
    expect(failureKind("/Volumes/SD/a.mov: No such file or directory")).toBe("sourceMissing");
  });
  it("깨진 원본", () => {
    expect(failureKind("/a.mp4: Invalid data found when processing input")).toBe("badMedia");
    expect(failureKind("[mov,mp4 @ 0x1] moov atom not found")).toBe("badMedia");
    expect(failureKind("Error opening input file /a.mkv.")).toBe("badMedia");
  });
  it("원인이 둘이면 뚜렷한 쪽 (디스크가 가득 차면 입출력 오류도 같이 나온다)", () => {
    expect(failureKind("Input/output error\nNo space left on device")).toBe("diskFull");
  });
  it("모르는 오류·빈 값·macOS 접근 거부(따로 안내)는 null", () => {
    for (const v of ["encoder exploded", "", null, undefined, "Operation not permitted (os error 1)"]) expect(failureKind(v)).toBeNull();
  });
});
