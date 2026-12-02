/**
 * ffmpeg·파일 오류 원문을 사용자가 할 일로 바꿔 주는 분류 (docs/stability-plan.md 3단계).
 * 원문은 그대로 두고(자세히), 그 아래에 "무엇을 하면 되는지" 한 줄을 붙인다.
 * macOS 접근 거부(Operation not permitted)는 permissions.ts가 따로 안내한다.
 */
export type FailureKind = "diskFull" | "noWriteAccess" | "ioError" | "sourceMissing" | "badMedia";

// 먼저 맞는 것이 이긴다: 원인이 뚜렷한 것부터
const RULES: [FailureKind, RegExp][] = [
  ["diskFull", /No space left on device|Disk quota exceeded|\(os error (28|69)\)/i],
  ["noWriteAccess", /Permission denied|Read-only file system|\(os error (13|30)\)/i],
  ["ioError", /Input\/output error|Device not configured|Stale file handle|Socket is not connected|Connection reset|\(os error (5|6|70)\)/i],
  ["sourceMissing", /No such file or directory|\(os error 2\)/i],
  ["badMedia", /Invalid data found when processing input|moov atom not found|EBML header parsing failed|could not find codec parameters|Error opening input|Conversion failed!/i],
];

/** 오류 글이 어떤 흔한 실패인지. 모르면 null */
export function failureKind(msg: string | null | undefined): FailureKind | null {
  if (!msg) return null;
  for (const [kind, re] of RULES) if (re.test(msg)) return kind;
  return null;
}
