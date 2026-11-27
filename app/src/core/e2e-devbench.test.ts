import { describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeProfile, runDeviceBench, suggestedSplit } from "./deviceProfile";

// 실제 ffmpeg로 기기 측정을 돌려 본다 (4K 인코딩을 여러 번 하므로 E2E_DEVBENCH=1 일 때만). FFMPEG로 실행 파일 지정 가능.
const ff = process.env.FFMPEG ?? "ffmpeg";
const run = (args: string[]) =>
  new Promise<{ ok: boolean; output: string; sec: number }>((res) => {
    const t = Date.now();
    const p = spawn(ff, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("close", (code) => res({ ok: code === 0, output: err, sec: (Date.now() - t) / 1000 }));
  });

describe.skipIf(!process.env.E2E_DEVBENCH)("e2e 기기 측정", () => {
  it("시험 영상을 만들고 인코더·디코더 처리량을 잰 뒤 파일을 지운다", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dadumi-devbench-"));
    try {
      const p = await runDeviceBench(
        {
          run,
          // 앱은 진행 정보로 시작 직후를 빼고 재지만, 여기서는 전체 시간으로 어림한다 (6초 분량 × 개수)
          speed: async (runs) => {
            const t = Date.now();
            const rs = await Promise.all(runs.map(run));
            expect(rs.every((r) => r.ok), rs.map((r) => r.output).join("\n").slice(-400)).toBe(true);
            return (6 * runs.length) / ((Date.now() - t) / 1000);
          },
          remove: async (f) => rmSync(f, { force: true }),
        },
        dir, "e2e", 1,
      );
      console.log(describeProfile(p), "· 권장 동시 수", suggestedSplit(p));
      expect(p.enc.every((x) => x > 0.1) && p.dec.every((x) => x > 0.1)).toBe(true);
      expect(existsSync(join(dir, "devbench-1.yuv")) || existsSync(join(dir, "devbench-1.mp4"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180000);
});
