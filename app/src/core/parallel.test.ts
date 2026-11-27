import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCommand, resolveSegments } from "./buildCommand";
import { buildParallel, probeArgs, probeAt, sliceProject, splitPoints } from "./parallel";
import { moovFirst } from "./mp4atoms.testutil";
import { DEFAULT_OUTPUT, type Project } from "./project";

const st = (avg: number) => ({ lo: 0.2, hi: 0.7, avg, sat: 18 });
const base = (): Project => ({
  clips: [
    { path: "/a.mp4", duration: 100, segments: [{ start: 10, end: 40 }], colorStats: st(0.4), compound: "k" },
    { path: "/b.mp4", duration: 60, segments: [], colorStats: st(0.2), compound: "k" },
  ],
  music: [{ path: "/m.mp3", duration: 200 }],
  output: { ...DEFAULT_OUTPUT, path: "/out/x.mp4", fps: 30, codec: "hevc_videotoolbox", vtQuality: 50, color: "auto", colorStrength: 1, colorStyle: "standard", parallel: 2 },
});
const total = (p: Project) => resolveSegments(p.clips).reduce((a, s) => a + s.seg.end - s.seg.start, 0);

describe("동시 인코딩 (나눠서 인코딩 후 이어 붙이기)", () => {
  it("나누는 자리는 프레임 경계, 조각 길이의 합은 전체", () => {
    const p = base();
    expect(splitPoints(p, 2)).toEqual([0, 45, 90]);
    p.output.fps = 60000 / 1001;
    p.output.fpsExpr = "60000/1001";
    const pts = splitPoints(p, 2);
    expect(Math.abs(pts[1] * (60000 / 1001) - Math.round(pts[1] * (60000 / 1001)))).toBeLessThan(1e-9);
    const parts = [sliceProject(p, pts[0], pts[1]), sliceProject(p, pts[1], pts[2])];
    expect(Math.abs(total(parts[0]) + total(parts[1]) - 90)).toBeLessThan(1 / 30);
  });

  it("파일 경계를 넘는 구간: a의 일부 + b의 일부, 컴파운드 색 통계는 전체 기준으로 고정", () => {
    const p = base();
    const s = sliceProject(p, 20, 50); // a 30~40 (10초) + b 0~20
    expect(s.clips.map((c) => [c.path, c.segments])).toEqual([
      ["/a.mp4", [{ start: 30, end: 40 }]],
      ["/b.mp4", [{ start: 0, end: 20 }]],
    ]);
    expect(s.clips.every((c) => !c.compound)).toBe(true);
    // 두 구성원 모두 전체 컴파운드의 가중 평균 통계 (a 30초 × 0.4 + b 60초 × 0.2) / 90
    expect(s.clips[0].colorStats!.avg).toBeCloseTo((30 * 0.4 + 60 * 0.2) / 90, 9);
    expect(s.clips[1].colorStats).toEqual(s.clips[0].colorStats);
    expect(s.music).toEqual([]);
  });

  it("계획: 조각 인코딩 2개(영상만, 색인 자리 잡지 않음) + 이어 붙이기·음악·최종 출력", () => {
    const plan = buildParallel(base(), 2, "/tmp/dadumi", "j1");
    expect(plan.stage.runs).toHaveLength(2);
    expect(plan.stage.temps).toEqual(["/tmp/dadumi/par-j1-0.mp4.part", "/tmp/dadumi/par-j1-1.mp4.part"]);
    expect(plan.stage.durations).toEqual([45, 45]);
    for (const r of plan.stage.runs) {
      expect(r).not.toContain("+faststart");
      expect(r).not.toContain("-moov_size");
      expect(r.join(" ")).not.toContain(".mp3");
      expect(r.join(" ")).toContain("-prio_speed 1");
    }
    expect(plan.stage.list).toBe("file '/tmp/dadumi/par-j1-0.mp4.part'\nfile '/tmp/dadumi/par-j1-1.mp4.part'\n");
    const m = plan.mux.join(" ");
    expect(m).toContain("-f concat -safe 0 -i /tmp/dadumi/par-j1.txt -i /m.mp3");
    expect(m).toContain("-map 0:v -map [aout] -c:v copy -tag:v hvc1");
    expect(m).toContain("atrim=0:90");
    // 90초 30fps 영상 + 음악: (2702 + 4221) × 48 + 64KB → 4KB 단위로 올림 = 401408
    expect(m).toContain("-t 90 -moov_size 401408 -f mp4 /out/x.mp4.part");
    expect(m).not.toContain("+faststart");
    expect(plan.totalDuration).toBe(90);
  });

  it("속도 측정 명령: 실제 설정 그대로 일부만, 결과는 버림, 진행 정보 0.25초마다", () => {
    const p = base();
    const at = probeAt(p, 0.5, 6)!;
    expect(at).toBeGreaterThan(30); // 가운데 근처, b 안
    const a = probeArgs(p, at, 6).join(" ");
    expect(a).toContain("-nostats -stats_period 0.25");
    expect(a).toContain("-hwaccel videotoolbox");
    expect(a.endsWith("-t 6 -f null -")).toBe(true);
    expect(probeAt({ ...p, clips: [{ path: "/s.mp4", duration: 3, segments: [] }] }, 0.5, 6)).toBeNull();
  });
});

// 실제 하드웨어 인코딩: 나눠서 인코딩해 이어 붙인 결과가 한 번에 인코딩한 것과 같은지
const hasVt = spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }).stdout?.includes("hevc_videotoolbox");
const run = (args: string[]) => spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
const probe = (p: string, entries: string) =>
  spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", entries, "-of", "csv=p=0", p], { encoding: "utf8" }).stdout.trim();

describe.skipIf(!hasVt)("e2e 동시 인코딩", () => {
  it("한 번에 인코딩한 것과 프레임 수·길이·화면이 같다 (음악 포함)", () => {
    const dir = mkdtempSync(join(tmpdir(), "dadumi-par-"));
    try {
      const a = join(dir, "a.mp4");
      const b = join(dir, "b.mp4");
      const m = join(dir, "m.m4a");
      expect(run(["-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", a]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "mandelbrot=s=640x360:r=30", "-t", "4", "-c:v", "libx264", "-pix_fmt", "yuv420p", b]).status).toBe(0);
      expect(run(["-f", "lavfi", "-i", "sine=frequency=440:duration=20", "-c:a", "aac", m]).status).toBe(0);
      const p: Project = {
        clips: [{ path: a, duration: 6, segments: [{ start: 1, end: 5 }] }, { path: b, duration: 4, segments: [] }],
        music: [{ path: m, duration: 20 }],
        output: { ...DEFAULT_OUTPUT, path: join(dir, "one.mp4"), width: 640, height: 360, fps: 30, codec: "hevc_videotoolbox", vtQuality: 50, color: "none", musicFadeOutSec: 1 },
      };
      const one = buildCommand(p);
      expect(spawnSync("ffmpeg", one.args).status).toBe(0);
      renameSync(one.partPath, one.outputPath);

      const q = { ...p, output: { ...p.output, path: join(dir, "two.mp4"), parallel: 2 } };
      const plan = buildParallel(q, 2, dir, "t");
      for (const r of plan.stage.runs) expect(spawnSync("ffmpeg", r).status).toBe(0);
      writeFileSync(plan.stage.listFile, plan.stage.list);
      const mux = spawnSync("ffmpeg", plan.mux, { encoding: "utf8" });
      expect(mux.status, mux.stderr.slice(-400)).toBe(0);
      renameSync(plan.partPath, plan.outputPath);

      expect(probe(plan.outputPath, "stream=nb_read_frames")).toBe(probe(one.outputPath, "stream=nb_read_frames"));
      // 색인이 파일 앞쪽 (자리를 미리 잡아 다시 쓰지 않음)
      expect(moovFirst(one.outputPath)).toBe(true);
      expect(moovFirst(plan.outputPath)).toBe(true);
      const ad = (x: string) => Number(spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=duration", "-of", "csv=p=0", x], { encoding: "utf8" }).stdout);
      expect(Math.abs(ad(plan.outputPath) - ad(one.outputPath))).toBeLessThan(0.05);
      const ps = spawnSync("ffmpeg", ["-hide_banner", "-i", one.outputPath, "-i", plan.outputPath, "-lavfi", "psnr", "-f", "null", "-"], { encoding: "utf8" }).stderr;
      // 혼자 돌리면 비트 단위로 같을 때도 있지만, 나눈 자리의 키프레임 배치와 하드웨어 인코더의 부하에 따라
      // 조금씩 달라진다(이 합성 영상에서 45~55dB). 눈으로 구분할 수 없는 수준(40dB 이상)인지만 본다
      const avg = ps.match(/average:(inf|[\d.]+)/)?.[1];
      console.log("나눠 인코딩 vs 한 번에: PSNR", avg);
      expect(avg === "inf" || Number(avg) > 40).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);
});
