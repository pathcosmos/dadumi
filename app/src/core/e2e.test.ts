import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { renameSync } from "node:fs";
import { buildCommand } from "./buildCommand";
import { DEFAULT_OUTPUT, type Project } from "./project";

// 실제 파일이 필요한 통합 테스트: E2E_CLIP, E2E_DIR 환경변수가 있을 때만 실행
const clip = process.env.E2E_CLIP;
const dir = process.env.E2E_DIR;
describe.skipIf(!clip || !dir)("e2e", () => {
  it("실제 ffmpeg로 렌더", () => {
    const p: Project = {
      clips: [{ path: clip!, duration: 603, segments: [{ start: 5, end: 8 }, { start: 300, end: 303 }, { start: 590, end: 592 }] }],
      music: [{ path: `${dir}/m1.mp3`, duration: 8 }, { path: `${dir}/m2.mp3`, duration: 8 }],
      output: { ...DEFAULT_OUTPUT, path: `${dir}/out.mp4`, width: 1920, height: 1080, codec: "h264_videotoolbox", videoBitrateMbps: 12, musicFadeOutSec: 2 },
    };
    const { args, totalDuration, partPath, outputPath } = buildCommand(p);
    const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    renameSync(partPath, outputPath); // 앱(Rust)이 성공 시 하는 것과 동일
    const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "compact", `${dir}/out.mp4`], { encoding: "utf8" });
    console.log(probe.stdout);
    const d = Number(/duration=([\d.]+)/.exec(probe.stdout)![1]);
    expect(Math.abs(d - totalDuration)).toBeLessThan(0.2);
    expect(probe.stdout).toContain("codec_type=audio");
  }, 300000);
});

// UI 설정(기본값: 원본 해상도/fps, HEVC 하드웨어) → 프로젝트 → 실제 렌더
import * as E from "./editor";
describe.skipIf(!clip || !dir)("e2e: UI 기본 설정", () => {
  it("기본 설정으로 4K HEVC 렌더", () => {
    let clips = E.addClip([], { path: clip!, duration: 603.85, width: 3840, height: 2160, fps: 60000 / 1001 }, "a");
    clips = E.addSegment(clips, "a", 100, 104);
    clips = E.addSegment(clips, "a", 300, 303);
    const music = E.addMusic(E.addMusic([], { path: `${dir}/m1.mp3`, duration: 8 }, "1"), { path: `${dir}/m2.mp3`, duration: 8 }, "2");
    const p = E.toProject(clips, E.toMusicRefs(music), E.resolveOutput(E.DEFAULT_SETTINGS, clips, `${dir}/ui-default.mp4`));
    const { args, totalDuration, partPath, outputPath } = buildCommand(p);
    const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    renameSync(partPath, outputPath); // 앱(Rust)이 성공 시 하는 것과 동일
    const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate,codec_type:format=duration", "-of", "compact", `${dir}/ui-default.mp4`], { encoding: "utf8" });
    console.log(probe.stdout);
    expect(probe.stdout).toContain("codec_name=hevc");
    expect(probe.stdout).toContain("width=3840");
    expect(Math.abs(Number(/duration=([\d.]+)/.exec(probe.stdout)![1]) - totalDuration)).toBeLessThan(0.2);
  }, 300000);
});
