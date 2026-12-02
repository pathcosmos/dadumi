import { describe, expect, it } from "vitest";
import { createLogger, formatError, installGlobalHandlers } from "./diag";

describe("formatError", () => {
  it("Error는 이름·메시지·스택을, 나머지는 글로 만든다", () => {
    const e = new TypeError("나쁨");
    expect(formatError(e)).toContain("TypeError: 나쁨");
    expect(formatError("그냥 글")).toBe("그냥 글");
    expect(formatError({ a: 1 })).toBe('{"a":1}');
    expect(formatError(undefined)).toBe("undefined");
    const cyc: Record<string, unknown> = {};
    cyc.self = cyc;
    expect(formatError(cyc)).toBe("[object Object]");
  });
});

describe("createLogger", () => {
  it("분당 한도를 넘으면 한 번만 알리고 버린다, 1분 뒤 다시 보낸다", () => {
    const sent: string[] = [];
    let t = 0;
    const log = createLogger((_l, m) => void sent.push(m), () => t, 3);
    for (let i = 0; i < 10; i++) log("ERROR", `e${i}`);
    expect(sent.filter((m) => m.startsWith("e"))).toEqual(["e0", "e1", "e2"]);
    expect(sent.filter((m) => m.includes("너무 많아"))).toHaveLength(1);
    t = 61_000;
    log("ERROR", "later");
    expect(sent[sent.length - 1]).toBe("later");
  });

  it("보내다 던져도 호출한 쪽으로 번지지 않는다", () => {
    const log = createLogger(() => {
      throw new Error("끊김");
    });
    expect(() => log("ERROR", "x")).not.toThrow();
  });
});

describe("installGlobalHandlers", () => {
  it("error와 unhandledrejection을 기록한다", () => {
    const handlers: Record<string, (e: unknown) => void> = {};
    const target = { addEventListener: (n: string, f: (e: unknown) => void) => void (handlers[n] = f) } as unknown as Window;
    const got: string[] = [];
    installGlobalHandlers(target, (_l, m) => void got.push(m));
    handlers.error({ error: new Error("터짐"), message: "m", filename: "a.js", lineno: 3, colno: 4 });
    handlers.unhandledrejection({ reason: "거부됨" });
    expect(got[0]).toContain("window.onerror: Error: 터짐");
    expect(got[0]).toContain("(a.js:3:4)");
    expect(got[1]).toBe("unhandledrejection: 거부됨");
  });
});
