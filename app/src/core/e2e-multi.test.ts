import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readdirSync, renameSync } from "node:fs";
import * as E from "./editor";
import { buildCommand } from "./buildCommand";

// 실제 여러 원본을 합치고 자르고 음악으로 교체하는 흐름 검증 (E2E_ORIG_DIR, E2E_MUSIC_DIR, E2E_OUT 필요)
const origDir = process.env.E2E_ORIG_DIR;
const musicDir = process.env.E2E_MUSIC_DIR;
const out = process.env.E2E_OUT;
const probeDur = (p: string) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], { encoding: "utf8" }).stdout);

describe.skipIf(!origDir || !musicDir || !out)("e2e multi", () => {
  it("원본 3개 합치기 + 구간 자르기 + 원음 제거 + 음악 2곡 교체", () => {
    const vids = readdirSync(origDir!).filter((f) => /^VID_.*\.mp4$/.test(f)).slice(0, 3);
    let clips: E.Clips = [];
    vids.forEach((v, i) => {
      const path = `${origDir}/${v}`;
      clips = E.addClip(clips, { path, duration: probeDur(path), width: 3840, height: 2160, fps: 60000 / 1001 }, `c${i}`);
    });
    // 클립마다 서로 다른 구간 2개씩 (자르기), 중간 부분 제거
    for (const [i, c] of [...clips].entries()) {
      clips = E.addSegment(clips, c.id, 30 + i * 10, 34 + i * 10);
      clips = E.addSegment(clips, c.id, 200, 203);
    }
    let music: E.MusicItem[] = [];
    ["01.mp3", "02.mp3"].forEach((m, i) => (music = E.addMusic(music, { path: `${musicDir}/${m}`, duration: probeDur(`${musicDir}/${m}`) }, `m${i}`)));
    const p = E.toProject(clips, E.toMusicRefs(music), E.resolveOutput(E.DEFAULT_SETTINGS, clips, `${out}/multi.mp4`));
    const { args, totalDuration, warnings, partPath, outputPath } = buildCommand(p);
    console.log("총 길이(예상)", totalDuration, "경고", warnings, "음악 합", E.musicTotal(music));
    const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    renameSync(partPath, outputPath); // 앱(Rust)이 성공 시 하는 것과 동일
    const info = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,duration", "-of", "json", `${out}/multi.mp4`], { encoding: "utf8" });
    const j = JSON.parse(info.stdout).streams as { codec_type: string; codec_name: string; width?: number; duration: string }[];
    console.log(JSON.stringify(j));
    expect(j.filter((s) => s.codec_type === "audio")).toHaveLength(1);
    expect(Math.abs(probeDur(`${out}/multi.mp4`) - totalDuration)).toBeLessThan(0.2);
    expect(j.find((s) => s.codec_type === "video")!.codec_name).toBe("hevc");
  }, 600000);
});
