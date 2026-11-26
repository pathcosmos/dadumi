import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import * as E from "./editor";
import { buildCommand } from "./buildCommand";
import { colorParams, describe as describeColor, summarize, type ColorStats } from "./color";

// 실제 영상으로 색 분석 → 클립별 보정 → 인코딩 결과 통계, LUT 경로 이스케이프 (E2E_ORIG, E2E_OUT 필요)
const orig = process.env.E2E_ORIG;
const out = process.env.E2E_OUT;
const stat = (file: string, t: number, extra = ""): ColorStats & { u: number; v: number } => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-ss", String(t), "-i", file, "-frames:v", "1", "-an", "-vf", `scale=640:-2${extra},format=yuv420p,signalstats,metadata=print`, "-f", "null", "-"], { encoding: "utf8" });
  const g = (k: string) => Number(new RegExp(`signalstats\\.${k}=([\\d.]+)`).exec(r.stderr)![1]);
  return { lo: g("YLOW") / 255, hi: g("YHIGH") / 255, avg: g("YAVG") / 255, sat: g("SATAVG"), u: g("UAVG"), v: g("VAVG") };
};

describe.skipIf(!orig || !out)("e2e 색 보정", () => {
  it("파일 분석 → 고정 보정 → 결과가 목표 쪽으로 이동", () => {
    const dur = 600;
    const samples = Array.from({ length: 8 }, (_, k) => stat(orig!, (dur * (k + 0.5)) / 8, ":out_range=limited"));
    const st = summarize(samples)!;
    const p = colorParams(st, 0.7);
    console.log("분석", JSON.stringify(st), "→", describeColor(p));
    let clips = E.addClip([], { path: orig!, duration: 603, width: 3840, height: 2160, fps: 60000 / 1001, fpsExpr: "60000/1001" }, "a");
    clips = [{ ...clips[0], colorStats: st }];
    clips = E.addSegment(clips, "a", 120, 123);
    const s = { ...E.DEFAULT_SETTINGS, encodeMode: "fixed" as const, codec: "h264_videotoolbox" as const, resolution: "1080" as const, videoBitrateMbps: 20, color: "auto" as const, colorStrength: 0.7 };
    const b = buildCommand(E.toProject(clips, [], E.resolveOutput(s, clips, `${out}/color-auto.mp4`)));
    expect(spawnSync("ffmpeg", b.args, { encoding: "utf8" }).status).toBe(0);
    renameSync(b.partPath, b.outputPath);
    const before = stat(orig!, 121.5, ":out_range=limited");
    const after = stat(`${out}/color-auto.mp4`, 1.5);
    console.log("전", JSON.stringify(before), "\n후", JSON.stringify(after));
    if (p.contrast > 1.01) expect(after.hi - after.lo).toBeGreaterThan(before.hi - before.lo);
    if (p.saturation > 1.01) expect(after.sat).toBeGreaterThan(before.sat);
  }, 300000);

  it("LUT: 이름에 공백·콜론·작은따옴표가 있어도 적용 (따뜻한 색 LUT → 붉은 쪽 이동)", () => {
    const dir = `${out}/lut dir`;
    mkdirSync(dir, { recursive: true });
    const lut = `${dir}/warm:look's.cube`;
    const N = 9;
    const lines = ["TITLE \"warm\"", `LUT_3D_SIZE ${N}`];
    for (let bI = 0; bI < N; bI++) for (let gI = 0; gI < N; gI++) for (let rI = 0; rI < N; rI++) {
      const [r, g, bb] = [rI / (N - 1), gI / (N - 1), bI / (N - 1)];
      lines.push(`${Math.min(1, r * 1.15).toFixed(5)} ${g.toFixed(5)} ${(bb * 0.85).toFixed(5)}`);
    }
    writeFileSync(lut, lines.join("\n") + "\n");
    let clips = E.addClip([], { path: orig!, duration: 603, width: 3840, height: 2160 }, "a");
    clips = E.addSegment(clips, "a", 120, 122);
    const s = { ...E.DEFAULT_SETTINGS, encodeMode: "fixed" as const, codec: "h264_videotoolbox" as const, resolution: "720" as const, videoBitrateMbps: 8, color: "lut" as const, lutPath: lut };
    const b = buildCommand(E.toProject(clips, [], E.resolveOutput(s, clips, `${out}/color-lut.mp4`)));
    const r = spawnSync("ffmpeg", b.args, { encoding: "utf8" });
    expect(r.status, r.stderr.slice(-400)).toBe(0);
    renameSync(b.partPath, b.outputPath);
    const before = stat(orig!, 121, ":out_range=limited");
    const after = stat(`${out}/color-lut.mp4`, 1);
    console.log("LUT 전 U/V", before.u, before.v, "후", after.u, after.v);
    expect(after.v).toBeGreaterThan(before.v + 2); // 빨강 증가 → V(Cr) 증가
    expect(after.u).toBeLessThan(before.u - 2); // 파랑 감소 → U(Cb) 감소
  }, 300000);
});
