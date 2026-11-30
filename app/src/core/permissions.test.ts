import { describe, expect, it } from "vitest";
import { isPermissionError, isProtectedPath } from "./permissions";

describe("macOS 접근 권한", () => {
  it("접근이 막힌 오류를 알아본다 (Rust io 오류, ffmpeg 출력)", () => {
    expect(isPermissionError("Operation not permitted (os error 1)")).toBe(true);
    expect(isPermissionError("/Volumes/Card/VID.mp4: Operation not permitted")).toBe(true);
    expect(isPermissionError("쓸 수 없습니다: Operation not permitted (os error 1)")).toBe(true);
    expect(isPermissionError("No such file or directory (os error 2)")).toBe(false);
    expect(isPermissionError("(os error 13)")).toBe(false);
    expect(isPermissionError(null)).toBe(false);
    expect(isPermissionError("")).toBe(false);
  });
  it("macOS가 허용을 묻는 위치", () => {
    expect(isProtectedPath("/Volumes/NAS/out")).toBe(true);
    expect(isProtectedPath("/Users/a/Documents/영상")).toBe(true);
    expect(isProtectedPath("/Users/a/Desktop")).toBe(true);
    expect(isProtectedPath("/Users/a/Downloads/x.mp4")).toBe(true);
    expect(isProtectedPath("/Users/a/Library/Mobile Documents/com~apple~CloudDocs/x")).toBe(true);
    expect(isProtectedPath("/Users/a/Movies/Dadumi")).toBe(false);
    expect(isProtectedPath("/Users/a/DocumentsBackup")).toBe(false);
    expect(isProtectedPath("/private/tmp/x")).toBe(false);
  });
});
