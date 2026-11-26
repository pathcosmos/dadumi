import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync, renameSync } from "node:fs";
import * as E from "./editor";
import { buildCommand } from "./buildCommand";
import { parseProject } from "./projectDoc";

// 앱에서 편집해 자동 보관된 프로젝트를 실제로 인코딩해 본다 (E2E_SLOT, E2E_OUT 필요). 빠르게 720p 고정 비트레이트로.
const slot = process.env.E2E_SLOT;
const out = process.env.E2E_OUT;
const dur = (p: string, sel: string) =>
  Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", sel, "-show_entries", "stream=duration", "-of", "csv=p=0", p], { encoding: "utf8" }).stdout);

describe.skipIf(!slot || !out)("e2e 자동 보관 프로젝트 인코딩", () => {
  it("타임라인 길이대로, 음악은 반복해서 끝까지 채워진다", () => {
    const doc = parseProject(JSON.stringify(JSON.parse(readFileSync(slot!, "utf8")).doc));
    const s = { ...doc.settings, encodeMode: "fixed" as const, codec: "h264_videotoolbox" as const, resolution: "720" as const, videoBitrateMbps: 6 };
    const p = E.toProject(doc.clips, E.toMusicRefs(doc.music), E.resolveOutput(s, doc.clips, `${out}/slot.mp4`));
    const b = buildCommand(p);
    console.log("타임라인", E.timeline(doc.clips).total, "음악 입력", b.args.filter((a) => a.endsWith(".mp3")).length, "경고", b.warnings);
    const r = spawnSync("ffmpeg", b.args, { encoding: "utf8" });
    expect(r.status, r.stderr.slice(-500)).toBe(0);
    renameSync(b.partPath, b.outputPath);
    const v = dur(`${out}/slot.mp4`, "v:0");
    const a = dur(`${out}/slot.mp4`, "a:0");
    console.log("영상", v, "오디오", a);
    expect(Math.abs(v - E.timeline(doc.clips).total)).toBeLessThan(0.15);
    expect(Math.abs(a - v)).toBeLessThan(0.15);
  }, 300000);
});
