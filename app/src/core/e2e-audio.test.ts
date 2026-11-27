import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand, normalizeGainDb } from "./buildCommand";
import { buildParallel } from "./parallel";
import { DEFAULT_OUTPUT, type Project } from "./project";

const run = (args: string[]) => spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const hasVt = hasFfmpeg && spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }).stdout.includes("hevc_videotoolbox");
const adur = (p: string) => Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=duration", "-of", "csv=p=0", p], { encoding: "utf8" }).stdout);
/** 구간 [a, b)의 평균 소리 크기 (dB) */
const meanDb = (p: string, a: number, b: number) => {
  const e = spawnSync("ffmpeg", ["-hide_banner", "-ss", String(a), "-t", String(b - a), "-i", p, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  return Number(e.match(/mean_volume: (-?[\d.]+) dB/)?.[1] ?? -999);
};

describe("원본 소리 명령", () => {
  const base = (): Project => ({
    clips: [
      { path: "/a.mp4", duration: 10, segments: [{ start: 1, end: 5 }], hasAudio: true },
      { path: "/b.mp4", duration: 6, segments: [], hasAudio: false },
    ],
    music: [{ path: "/m.mp3", duration: 30 }],
    output: { ...DEFAULT_OUTPUT, path: "/out/x.mp4", fps: 30 },
  });
  const graph = (p: Project) => { const a = buildCommand(p).args; return a[a.indexOf("-filter_complex") + 1]; };

  it("기본(빼기): 원본 소리를 쓰지 않는다", () => {
    expect(graph(base())).not.toMatch(/\[0:a\]|anullsrc|amix/);
  });
  it("유지 + 음악: 구간마다 원본 소리(없는 원본은 무음)를 이어 음악과 섞는다, 크기는 각각", () => {
    const p = base();
    p.output = { ...p.output, originalAudio: "keep", originalVolume: 0.8, musicVolume: 0.5 };
    const g = graph(p);
    expect(g).toContain("[0:a]asetpts=PTS-STARTPTS,aresample=48000");
    expect(g).toContain("apad=whole_dur=4,atrim=0:4[o0]");
    expect(g).toContain("anullsrc=r=48000:cl=stereo,atrim=0:6");
    expect(g).toContain("[o0][o1]concat=n=2:v=0:a=1,volume=0.8[orig]");
    expect(g).toContain("[2:a]aresample=48000"); // 음악은 영상 구간 입력 뒤
    expect(g).toContain(",volume=0.5[mus]");
    expect(g).toContain("[orig][mus]amix=inputs=2:duration=first:normalize=0,atrim=0:10[aout]");
    expect(buildCommand(p).args).toContain("[aout]");
  });
  it("유지 + 음악 없음: 원본 소리만, 무음 경고 없음", () => {
    const p = base();
    p.music = [];
    p.output = { ...p.output, originalAudio: "keep" };
    const b = buildCommand(p);
    expect(graph(p)).toContain("[o0][o1]concat=n=2:v=0:a=1,atrim=0:10[aout]");
    expect(b.args.join(" ")).toContain("-c:a aac");
    expect(b.warnings.join()).not.toContain("무음 영상");
  });
  it("나눠 인코딩: 조각은 영상만, 이어 붙일 때 원본에서 소리만 다시 읽어 섞는다", () => {
    const p = { ...base(), output: { ...base().output, codec: "hevc_videotoolbox" as const, vtQuality: 50, originalAudio: "keep" as const, parallel: 2 } };
    const plan = buildParallel(p, 2, "/tmp/d", "j");
    for (const r of plan.stage.runs) expect(r.join(" ")).not.toMatch(/\[\d+:a\]|amix|-c:a/);
    const m = plan.mux.join(" ");
    expect(m).toContain("-i /tmp/d/par-j.txt -vn -ss 1 -t 4 -i /a.mp4 -vn -ss 0 -t 6 -i /b.mp4 -i /m.mp3");
    expect(m).toContain("[1:a]asetpts"); // 첫 구간의 소리는 1번 입력
    expect(m).toContain("[3:a]aresample"); // 음악은 그 뒤
    expect(m).toContain("-map 0:v -map [aout]");
  });
});

describe.skipIf(!hasVt)("e2e 원본 소리 유지", () => {
  it("소리 있는 원본·없는 원본을 이어 붙이고 음악과 섞는다 (한 번에·나눠서 같은 길이)", () => {
    const dir = mkdtempSync(join(tmpdir(), "dadumi-audio-"));
    try {
      const a = join(dir, "a.mp4"); // 440Hz 소리 있음
      const b = join(dir, "b.mp4"); // 소리 없음
      const m = join(dir, "m.m4a"); // 음악 1000Hz, 30초
      expect(run(["-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=6", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", a]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=40", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", b]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "sine=frequency=1000:duration=90", "-c:a", "aac", m]).status).toBe(0);
      const mk = (out: string, over: Partial<Project["output"]>): Project => ({
        clips: [{ path: a, duration: 6, segments: [{ start: 1, end: 5 }], hasAudio: true }, { path: b, duration: 40, segments: [], hasAudio: false }],
        music: [{ path: m, duration: 90 }],
        output: { ...DEFAULT_OUTPUT, path: join(dir, out), width: 320, height: 180, fps: 30, codec: "hevc_videotoolbox", vtQuality: 50, color: "none", musicFadeOutSec: 0, originalAudio: "keep", ...over },
      });
      // 한 번에: 원본 소리만 (음악 크기 0)
      const one = buildCommand(mk("one.mp4", { musicVolume: 0 }));
      expect(spawnSync("ffmpeg", one.args).status).toBe(0);
      renameSync(one.partPath, one.outputPath);
      expect(Math.abs(adur(one.outputPath) - 44)).toBeLessThan(0.1);
      expect(meanDb(one.outputPath, 0.5, 3.5)).toBeGreaterThan(-40); // a 구간: 원본 소리
      expect(meanDb(one.outputPath, 10, 40)).toBeLessThan(-80); // b 구간: 원본에 소리가 없어 무음
      // 나눠서: 원본 + 음악
      const p = mk("two.mp4", { parallel: 2 });
      const plan = buildParallel(p, 2, dir, "t");
      for (const r of plan.stage.runs) expect(spawnSync("ffmpeg", r).status).toBe(0);
      writeFileSync(plan.stage.listFile, plan.stage.list);
      const mux = spawnSync("ffmpeg", plan.mux, { encoding: "utf8" });
      expect(mux.status, mux.stderr.slice(-400)).toBe(0);
      renameSync(plan.partPath, plan.outputPath);
      expect(Math.abs(adur(plan.outputPath) - 44)).toBeLessThan(0.1);
      expect(meanDb(plan.outputPath, 10, 40)).toBeGreaterThan(-40); // b 구간: 음악이 들림
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);
});

describe("음악 크기 맞추기", () => {
  const p = (over: Partial<Project["output"]>, loud: (number | undefined)[]): Project => ({
    clips: [{ path: "/a.mp4", duration: 100, segments: [] }],
    music: loud.map((l, i) => ({ path: `/m${i}.mp3`, duration: 40, ...(l !== undefined ? { loudness: l } : {}) })),
    output: { ...DEFAULT_OUTPUT, path: "/out/x.mp4", fps: 30, musicRepeat: false, ...over },
  });
  const graph = (x: Project) => { const a = buildCommand(x).args; return a[a.indexOf("-filter_complex") + 1]; };

  it("목표까지의 증감: 조용한 곡은 키우고 큰 곡은 줄이되, 지나치게 키우지 않는다", () => {
    expect(normalizeGainDb(-16)).toBe(0);
    expect(normalizeGainDb(-24.3)).toBe(8.3);
    expect(normalizeGainDb(-9)).toBe(-7);
    expect(normalizeGainDb(-45)).toBe(15);
    expect(normalizeGainDb(-70)).toBe(0); // 무음
    expect(normalizeGainDb(undefined)).toBe(0);
  });
  it("켜면 곡마다 증감을 넣고 끝에 리미터, 끄면 그대로", () => {
    const on = graph(p({ musicNormalize: true }, [-24, -10, undefined]));
    expect(on).toContain("[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=8dB[a0]");
    expect(on).toContain("[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=-6dB[a1]");
    expect(on).toContain("[3:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a2]");
    expect(on).toContain(",alimiter=limit=0.891:level=0:latency=1[aout]");
    expect(buildCommand(p({ musicNormalize: true }, [-24, -10, undefined])).warnings.join()).toContain("음악 1곡은 크기를 맞추지 않고");
    const off = graph(p({}, [-24, -10]));
    expect(off).not.toMatch(/dB\[a|alimiter/);
  });
});

describe.skipIf(!hasVt)("e2e 음악 크기 맞추기", () => {
  it("크기가 크게 다른 두 곡이 결과에서는 비슷한 크기로 들린다", () => {
    const dir = mkdtempSync(join(tmpdir(), "dadumi-norm-"));
    try {
      const v = join(dir, "v.mp4");
      const quiet = join(dir, "quiet.m4a");
      const loud = join(dir, "loud.m4a");
      expect(run(["-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=20", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", v]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "sine=frequency=500:duration=10", "-af", "volume=-30dB", "-c:a", "aac", "-b:a", "192k", quiet]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "sine=frequency=500:duration=10", "-af", "volume=-6dB", "-c:a", "aac", "-b:a", "192k", loud]).status).toBe(0);
      const lufs = (f: string) => Number(spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-i", f, "-af", "ebur128=framelog=quiet", "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/I:\s+(-?[\d.]+) LUFS/g)!.pop()!.match(/-?[\d.]+/)![0]);
      const out = join(dir, "out.mp4");
      const proj: Project = {
        clips: [{ path: v, duration: 20, segments: [] }],
        music: [quiet, loud].map((path) => ({ path, duration: 10, loudness: lufs(path) })),
        output: { ...DEFAULT_OUTPUT, path: out, fps: 30, codec: "hevc_videotoolbox", vtQuality: 40, musicFadeOutSec: 0, musicRepeat: false, musicNormalize: true },
      };
      const before = meanDb(quiet, 1, 9) - meanDb(loud, 1, 9);
      expect(before).toBeLessThan(-20);
      const r = spawnSync("ffmpeg", buildCommand(proj).args, { encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
      const after = meanDb(out, 1, 9) - meanDb(out, 11, 19);
      expect(Math.abs(after)).toBeLessThan(1.5);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
