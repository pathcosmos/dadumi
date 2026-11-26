import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import * as E from "./editor";
import { buildCommand } from "./buildCommand";

// 소프트웨어 x265 2-pass가 생성된 인자 그대로 동작하는지 (E2E_ORIG, E2E_OUT 필요)
const orig = process.env.E2E_ORIG;
const out = process.env.E2E_OUT;
describe.skipIf(!orig || !out)("e2e 소프트웨어 2-pass", () => {
  it("선행 패스 → 최종 패스, 로그 생성, 10bit HEVC", () => {
    let clips = E.addClip([], { path: orig!, duration: 600, width: 3840, height: 2160, fps: 60000 / 1001 }, "a");
    clips = E.addSegment(clips, "a", 100, 104);
    const o = E.resolveOutput({ ...E.DEFAULT_SETTINGS, encodeMode: "software", resolution: "1080", videoBitrateMbps: 20 }, clips, `${out}/sw2.mp4`);
    const b = buildCommand(E.toProject(clips, [], o), { tmpDir: out });
    expect(b.prePasses).toHaveLength(1);
    for (const a of [...b.prePasses, b.args]) {
      const r = spawnSync("ffmpeg", a, { encoding: "utf8" });
      expect(r.status, r.stderr.slice(-400)).toBe(0);
    }
    renameSync(b.partPath, b.outputPath); // 앱(Rust)이 성공 시 하는 것과 동일
    expect(existsSync(`${out}/sw2.mp4`)).toBe(true);
    const p = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,pix_fmt,width,color_range", "-of", "csv=p=0", `${out}/sw2.mp4`], { encoding: "utf8" }).stdout.trim();
    console.log(p);
    expect(p).toBe("hevc,1920,yuv420p10le,tv");
  }, 300000);
});
