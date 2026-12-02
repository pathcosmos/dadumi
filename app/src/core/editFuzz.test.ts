import { describe, it } from "vitest";
import { run } from "./editFuzzKit";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
describe("편집 퍼즈 (시드 20 × 500단계)", () => {
  for (const seed of SEEDS) {
    it(`시드 ${seed}`, () => {
      const res = run(seed, 500);
      if (res.failure) {
        const f = res.failure;
        throw new Error(`시드 ${seed} 단계 ${f.step} ${f.op.name}(${JSON.stringify(f.op.args)}): ${f.reason.join("; ")}`);
      }
    });
  }
});
