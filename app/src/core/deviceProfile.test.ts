import { describe, expect, it } from "vitest";
import { BASIS_PX, benchCommands, modelSpeeds, profileValid, runDeviceBench, suggestedSplit, type DeviceProfile } from "./deviceProfile";

// docs/encode-optimization-plan.md 6절의 M4 Max 측정값
const m4max: DeviceProfile = { v: 1, at: 0, id: "x", enc: [3.16, 3.45, 3.41], dec: [2.16, 4.31] };

describe("기기 프로필", () => {
  it("n개로 나눈 속도 = min(n × 한 번에, 인코더 n개 총량, 읽기 한계)", () => {
    const s = modelSpeeds(m4max, { outPx: BASIS_PX });
    expect(s[1]).toBeCloseTo(2.16); // 디코더 하나가 한계
    expect(s[2]).toBeCloseTo(3.45 * 0.9); // 인코더 총량이 한계 (실제 나눠 인코딩은 그 90%쯤, 11절)
    expect(s[3]).toBeCloseTo(3.41 * 0.9);
    expect(suggestedSplit(m4max)).toBe(2);
  });

  it("인코더가 하나뿐인 기기는 나누지 않고, 인코더가 넉넉한 기기는 더 나눈다", () => {
    expect(suggestedSplit({ ...m4max, enc: [1.9, 1.95, 1.9], dec: [2.4, 4.6] })).toBe(1);
    expect(suggestedSplit({ ...m4max, enc: [3.2, 6.1, 8.8], dec: [2.2, 4.4] })).toBe(3);
  });

  it("원본에서 잰 디코딩 속도와 읽기 한계를 반영, 출력 해상도가 작으면 그만큼 빠르게 본다", () => {
    const slow = modelSpeeds(m4max, { outPx: BASIS_PX, decode: 1.5, readCap: (n) => (n >= 2 ? 2.4 : undefined) });
    expect(slow).toEqual({ 1: 1.5, 2: 2.4, 3: 2.4 });
    const hd = modelSpeeds(m4max, { outPx: BASIS_PX / 4, decode: 8 });
    expect(hd[1]).toBeCloseTo(8);
    expect(hd[2]).toBeCloseTo(3.45 * 4 * 0.9);
  });

  it("프로필은 같은 ffmpeg·버전에서 90일까지", () => {
    expect(profileValid(m4max, "x", 89 * 864e5)).toBe(true);
    expect(profileValid(m4max, "x", 91 * 864e5)).toBe(false);
    expect(profileValid(m4max, "other", 0)).toBe(false);
    expect(profileValid(null, "x", 0)).toBe(false);
    expect(profileValid({ ...m4max, enc: [3] }, "x", 0)).toBe(false);
  });

  it("측정 순서: 시험 영상 → 인코더 1·2·3개 → 디코더 1·2개, 끝나면(실패해도) 시험 파일을 지운다", async () => {
    const log: string[] = [];
    const removed: string[] = [];
    const p = await runDeviceBench(
      { run: async (a) => (log.push(`run:${a[a.length - 1].split(".").pop()}`), { ok: true, output: "" }), speed: async (r) => (log.push(`speed:${r.length}`), r.length * 1.5), remove: async (f) => void removed.push(f) },
      "/tmp/d", "id", 42,
    );
    expect(log).toEqual(["run:yuv", "run:mp4", "speed:1", "speed:2", "speed:3", "speed:1", "speed:2"]);
    expect(p).toEqual({ v: 1, at: 42, id: "id", enc: [1.5, 3, 4.5], dec: [1.5, 3] });
    expect(removed).toEqual(["/tmp/d/devbench-42.yuv", "/tmp/d/devbench-42.mp4"]);
    const failing = runDeviceBench({ run: async () => ({ ok: false, output: "no encoder" }), speed: async () => 1, remove: async (f) => void removed.push(f) }, "/tmp/d", "id", 7);
    await expect(failing).rejects.toThrow("시험 영상");
    expect(removed).toHaveLength(4);
  });

  it("측정 명령: 인코더는 풀어 둔 프레임을 반복해 HEVC 10bit로, 디코더는 프레임을 GPU에 둔 채", () => {
    const c = benchCommands("/tmp/d", "1");
    expect(c.enc(2)).toHaveLength(2);
    expect(c.enc(1)[0].join(" ")).toContain("-stream_loop -1 -f rawvideo -pix_fmt yuv420p -s 3840x2160");
    expect(c.enc(1)[0].join(" ")).toContain("-profile:v main10");
    expect(c.dec(1)[0].join(" ")).toContain("-hwaccel_output_format videotoolbox_vld -i /tmp/d/devbench-1.mp4");
  });
});
