import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand } from "./buildCommand";
import { DEFAULT_OUTPUT, type Project } from "./project";

// 실제 ffmpeg로: 음악이 영상보다 길면 영상 끝에서 잘리고(페이드인·아웃 적용), 영상과 오디오 길이가 같다.
// 시험용 파일은 ffmpeg로 만들어 쓰므로 원본이 필요 없다 (ffmpeg가 없으면 건너뜀).
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const run = (args: string[]) => spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
const dur = (p: string, sel: string) =>
  Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", sel, "-show_entries", "stream=duration", "-of", "csv=p=0", p], { encoding: "utf8" }).stdout);

describe.skipIf(!hasFfmpeg)("e2e 음악이 영상보다 길 때", () => {
  it("영상 길이에서 잘리고 오디오·영상 길이가 같다", () => {
    const dir = mkdtempSync(join(tmpdir(), "dadumi-music-"));
    try {
      const v = (name: string, sec: number) => {
        const p = join(dir, name);
        expect(run(["-f", "lavfi", "-i", `testsrc2=s=320x180:r=30:d=${sec}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", p]).status).toBe(0);
        return p;
      };
      const m = (name: string, sec: number, hz: number) => {
        const p = join(dir, name);
        expect(run(["-f", "lavfi", "-i", `sine=frequency=${hz}:duration=${sec}`, "-c:a", "aac", p]).status).toBe(0);
        return p;
      };
      // 영상: a 2~6초(4초) + b 전체 3초 = 7초 / 음악: 12초 + 8초 = 20초
      const p: Project = {
        clips: [
          { path: v("a.mp4", 8), duration: 8, segments: [{ start: 2, end: 6 }] },
          { path: v("b.mp4", 3), duration: 3, segments: [] },
        ],
        music: [{ path: m("m1.m4a", 12, 440), duration: 12 }, { path: m("m2.m4a", 8, 660), duration: 8 }],
        output: { ...DEFAULT_OUTPUT, path: join(dir, "out.mp4"), width: 320, height: 180, fps: 30, codec: "libx264", videoBitrateMbps: 1, color: "none", musicFadeInSec: 1, musicFadeOutSec: 2, musicRepeat: true },
      };
      const b = buildCommand(p);
      // 첫 곡만으로 영상이 덮이므로 둘째 곡은 입력에 넣지 않는다
      expect(b.args.filter((a) => a.endsWith(".m4a"))).toEqual([p.music[0].path]);
      expect(b.args[b.args.indexOf("-filter_complex") + 1]).toContain("atrim=0:7,afade=t=in:st=0:d=1,afade=t=out:st=5:d=2");
      const r = spawnSync("ffmpeg", b.args, { encoding: "utf8" });
      expect(r.status, r.stderr.slice(-500)).toBe(0);
      renameSync(b.partPath, b.outputPath);
      const vd = dur(b.outputPath, "v:0");
      const ad = dur(b.outputPath, "a:0");
      expect(Math.abs(vd - 7)).toBeLessThan(0.05);
      expect(Math.abs(ad - 7)).toBeLessThan(0.05);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
