/**
 * 안정성 3단계(docs/stability-plan.md): 실제 ffmpeg로 환경 장애를 만들어, 앱이 쓰는 명령(buildCommand)이
 * 어떻게 끝나는지, 그 오류를 사람이 할 일로 분류할 수 있는지 확인한다.
 * 디스크 가득은 hdiutil로 만든 작은 디스크 이미지에 쓴다 (macOS 전용). ffmpeg가 없으면 건너뛴다.
 * 앱(Rust)이 실패 때 .part를 지우고 성공 때만 이름을 바꾸는 부분은 Rust 테스트·scripts/fault-app.py가 본다.
 */
import { afterAll, describe, expect, it } from "vitest";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, truncateSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand } from "./buildCommand";
import { failureKind } from "./errorHint";
import { DEFAULT_OUTPUT, type Project } from "./project";

const ok = (cmd: string, args: string[]) => spawnSync(cmd, args, { encoding: "utf8" }).status === 0;
const haveFfmpeg = ok("ffmpeg", ["-version"]) && ok("ffprobe", ["-version"]);
const haveHdiutil = process.platform === "darwin" && ok("hdiutil", ["help"]);
const isRoot = typeof process.getuid === "function" && process.getuid() === 0;

const root = mkdtempSync(join(tmpdir(), "dadumi-e2e-fault-"));
const cleanups: (() => void)[] = [];
afterAll(() => {
  for (const c of cleanups.reverse()) {
    try {
      c();
    } catch {
      /* 정리 실패는 무시 */
    }
  }
  try {
    chmodSync(join(root, "ro"), 0o755);
  } catch {
    /* 없을 수 있음 */
  }
  rmSync(root, { recursive: true, force: true });
});

/** 시험 원본 (키프레임 자주) */
function source(name: string, secs: number, size = "640x360"): string {
  const path = join(root, name);
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${size}:r=30:d=${secs}`, "-f", "lavfi", "-i", `sine=d=${secs}`, "-c:v", "libx264", "-preset", "ultrafast", "-g", "15", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", path],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`시험 원본을 만들지 못함: ${r.stderr}`);
  return path;
}

/** 앱이 만드는 인코딩 명령 (하드웨어 H.264, 1080p) */
function command(clipPath: string, outPath: string, duration: number, mbps = 12) {
  const p: Project = {
    clips: [{ path: clipPath, duration, width: 640, height: 360, segments: [] }],
    music: [],
    output: { ...DEFAULT_OUTPUT, path: outPath, width: 1920, height: 1080, fps: 30, codec: "h264_videotoolbox", videoBitrateMbps: mbps, tenBit: false },
  };
  return buildCommand(p);
}

const run = (args: string[]) => spawnSync("ffmpeg", args, { encoding: "utf8", timeout: 120_000 });
const tail = (s: string) => s.split("\n").slice(-12).join("\n");

describe.skipIf(!haveFfmpeg)("e2e 장애: 출력·원본 환경", () => {
  it.skipIf(!haveHdiutil)("디스크가 가득 차면 실패하고, 원인을 '저장 공간 부족'으로 분류한다", () => {
    const img = join(root, "full.dmg");
    const mnt = join(root, "mnt");
    mkdirSync(mnt);
    expect(ok("hdiutil", ["create", "-size", "4m", "-fs", "HFS+", "-volname", "DadumiFault", "-ov", img])).toBe(true);
    expect(ok("hdiutil", ["attach", "-nobrowse", "-mountpoint", mnt, img])).toBe(true);
    cleanups.push(() => void spawnSync("hdiutil", ["detach", "-force", mnt]));
    const src = source("full-src.mp4", 3);
    const cmd = command(src, join(mnt, "out.mp4"), 3, 60); // 60Mbps × 3초 ≈ 22MB > 4MB
    const r = run(cmd.args);
    expect(r.status, tail(r.stderr)).not.toBe(0);
    expect(failureKind(r.stderr), tail(r.stderr)).toBe("diskFull");
    // 앱은 실패하면 .part를 지운다 — 지우면 공간이 돌아온다
    if (existsSync(cmd.partPath)) unlinkSync(cmd.partPath);
    expect(existsSync(cmd.outputPath)).toBe(false);
  }, 120_000);

  it.skipIf(isRoot)("쓰기 권한 없는 출력 폴더면 실패하고 '쓰기 권한'으로 분류한다", () => {
    const ro = join(root, "ro");
    mkdirSync(ro);
    chmodSync(ro, 0o555);
    const src = source("ro-src.mp4", 2);
    const cmd = command(src, join(ro, "out.mp4"), 2);
    const r = run(cmd.args);
    expect(r.status, tail(r.stderr)).not.toBe(0);
    expect(failureKind(r.stderr), tail(r.stderr)).toBe("noWriteAccess");
    expect(existsSync(cmd.partPath)).toBe(false);
  });

  it("원본이 없으면 실패하고 '원본 없음'으로 분류한다", () => {
    const cmd = command(join(root, "never-existed.mp4"), join(root, "gone-out.mp4"), 2);
    const r = run(cmd.args);
    expect(r.status).not.toBe(0);
    expect(failureKind(r.stderr), tail(r.stderr)).toBe("sourceMissing");
  });

  it("잘린 원본이면 실패하고 '손상된 원본'으로 분류한다", () => {
    const src = source("cut-src.mp4", 3);
    truncateSync(src, Math.floor(statSync(src).size / 2));
    const cmd = command(src, join(root, "cut-out.mp4"), 3);
    const r = run(cmd.args);
    expect(r.status, tail(r.stderr)).not.toBe(0);
    expect(failureKind(r.stderr), tail(r.stderr)).toBe("badMedia");
  });

  it("0바이트 원본·글 파일 원본도 같은 분류", () => {
    for (const [name, body] of [["zero.mp4", ""], ["text.mp4", "영상이 아닙니다\n".repeat(100)]] as const) {
      const p = join(root, name);
      writeFileSync(p, body);
      const r = run(command(p, join(root, `${name}-out.mp4`), 2).args);
      expect(r.status, name).not.toBe(0);
      expect(failureKind(r.stderr), `${name}: ${tail(r.stderr)}`).toBe("badMedia");
    }
  });

  it("인코딩 중에 원본을 지워도 ffmpeg는 이미 연 파일로 끝까지 간다 (알려진 동작: 같은 디스크의 원본)", async () => {
    const src = source("del-src.mp4", 40);
    const cmd = command(src, join(root, "del-out.mp4"), 40);
    const { code, signal } = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      const child: ChildProcess = spawn("ffmpeg", cmd.args, { stdio: ["ignore", "ignore", "pipe"] });
      const timer = setTimeout(() => (child.kill("SIGKILL"), reject(new Error("60초 안에 끝나지 않음"))), 60_000);
      setTimeout(() => unlinkSync(src), 700);
      child.on("exit", (c, s) => (clearTimeout(timer), resolve({ code: c, signal: s })));
    });
    expect(signal).toBeNull();
    expect(code).toBe(0);
    expect(statSync(cmd.partPath).size).toBeGreaterThan(0);
  }, 90_000);

  it("인코딩 중에 ffmpeg가 kill -9 되면 시그널로 끝나고, 앱이 지울 .part만 남는다", async () => {
    const src = source("kill-src.mp4", 60);
    const cmd = command(src, join(root, "kill-out.mp4"), 60);
    const { code, signal } = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      const child: ChildProcess = spawn("ffmpeg", cmd.args, { stdio: ["ignore", "ignore", "pipe"] });
      const timer = setTimeout(() => (child.kill("SIGKILL"), reject(new Error("끝나지 않음"))), 60_000);
      setTimeout(() => child.kill("SIGKILL"), 900);
      child.on("exit", (c, s) => (clearTimeout(timer), resolve({ code: c, signal: s })));
    });
    expect(signal).toBe("SIGKILL");
    expect(code).toBeNull();
    expect(existsSync(cmd.outputPath)).toBe(false); // 최종 이름으로는 아무것도 없다
  }, 90_000);
});
