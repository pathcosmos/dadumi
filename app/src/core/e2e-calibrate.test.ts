import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { statSync, rmSync, renameSync } from "node:fs";
import * as E from "./editor";
import { buildCommand } from "./buildCommand";
import { parseVmaf, pickSamples, sampleEncodeArgs, sampleVmafArgs, searchQuality } from "./calibrate";

// 실제 영상으로 자동 화질 분석 전체 흐름 검증 (E2E_ORIG, E2E_OUT 필요). 앱의 러너와 같은 인자 생성기를 사용한다.
const orig = process.env.E2E_ORIG;
const out = process.env.E2E_OUT;
const probeDur = (p: string) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], { encoding: "utf8" }).stdout);

describe.skipIf(!orig || !out)("e2e 자동 화질", () => {
  it("샘플 분석 → q 선택 → 그 값으로 인코딩", async () => {
    let clips = E.addClip([], { path: orig!, duration: probeDur(orig!), width: 3840, height: 2160, fps: 60000 / 1001 }, "a");
    clips = E.addSegment(clips, "a", 100, 112);
    clips = E.addSegment(clips, "a", 300, 312);
    const project = E.toProject(clips, [], E.resolveOutput(E.DEFAULT_SETTINGS, clips, `${out}/auto.mp4`));
    const o = project.output;
    const samples = pickSamples(project);
    console.log("샘플", JSON.stringify(samples));
    let n = 0;
    const t0 = Date.now();
    const choice = await searchQuality({
      targetVmaf: o.autoQuality!.targetVmaf,
      capMbps: o.autoQuality!.capMbps,
      evaluate: async (q) => {
        n++;
        let mb = 0, vm = 0;
        for (const [i, s] of samples.entries()) {
          const f = `${out}/cal-${i}.mp4`;
          const enc = spawnSync("ffmpeg", sampleEncodeArgs(s, q, o, f), { encoding: "utf8" });
          expect(enc.status, enc.stderr).toBe(0);
          mb += (statSync(f).size * 8) / s.duration / 1e6;
          const cmp = spawnSync("ffmpeg", sampleVmafArgs(s, o, f), { encoding: "utf8" });
          const v = parseVmaf(cmp.stderr);
          expect(v, cmp.stderr.slice(-300)).not.toBeNull();
          vm += v!;
          rmSync(f);
        }
        console.log(`  시험 ${n}: q=${q} → ${(mb / samples.length).toFixed(1)}Mbps, VMAF ${(vm / samples.length).toFixed(1)}`);
        return { mbps: mb / samples.length, vmaf: vm / samples.length };
      },
    });
    console.log("선택:", JSON.stringify(choice), `분석 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
    expect(choice.reason).not.toBe("floor");
    const final = { ...project, output: { ...o, vtQuality: choice.q } };
    const b = buildCommand(final);
    const r = spawnSync("ffmpeg", b.args, { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    renameSync(b.partPath, b.outputPath); // 앱(Rust)이 성공 시 하는 것과 동일
    const mbps = (statSync(`${out}/auto.mp4`).size * 8) / b.totalDuration / 1e6;
    console.log(`최종 인코딩: ${mbps.toFixed(1)}Mbps (예측 ${choice.mbps?.toFixed(1)}Mbps)`);
    expect(mbps).toBeLessThanOrEqual(o.autoQuality!.capMbps * 1.25);
  }, 900000);
});
