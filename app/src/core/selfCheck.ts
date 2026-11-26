import type { UiSettings } from "./editor";
import type { SystemInfo } from "./recommend";

/** Rust `self_check` 결과 */
export interface CheckReport {
  osVersion: string;
  ffmpegPath: string;
  bundled: boolean;
  ffmpegVersion: string | null;
  ffmpegError: string | null;
  ffprobeOk: boolean;
  encoders: string[];
  /** null = 시험 인코딩 성공 */
  hevcError: string | null;
  h264Error: string | null;
  vmafScore: number | null;
  vmafError: string | null;
  outDir: string | null;
  outError: string | null;
  outFreeBytes: number | null;
}

export type Level = "ok" | "info" | "warn" | "fail";
export interface CheckRow {
  id: string;
  level: Level;
  title: string;
  detail: string;
  /** 문제가 있을 때 할 일 */
  hint?: string;
}

/** 지금 앱에 넣는 ffmpeg(Homebrew 빌드 복사본)가 요구하는 최소 macOS. 배포용 ffmpeg를 직접 빌드하면 함께 바꾼다. */
export const BUNDLE_MIN_MACOS = 26;
/** 출력 폴더 남은 용량이 이보다 적으면 경고 (4K 1시간 결과가 대략 10~25GB) */
export const LOW_FREE_BYTES = 20 * 1024 ** 3;

/** 이 Mac에서 실제로 쓸 수 있는 기능 */
export interface Caps {
  hwHevc: boolean;
  hwH264: boolean;
  x265: boolean;
  x264: boolean;
  vmaf: boolean;
}

export function capsOf(r: CheckReport): Caps {
  const has = (e: string) => r.encoders.includes(e);
  return {
    hwHevc: has("hevc_videotoolbox") && r.hevcError === null,
    hwH264: has("h264_videotoolbox") && r.h264Error === null,
    x265: has("libx265"),
    x264: has("libx264"),
    vmaf: r.vmafScore !== null && r.vmafScore > 90,
  };
}

/** 인코더 목록만 본 정보(system_info)에 실제 시험 결과를 반영한다 */
export function withCheck(info: SystemInfo, r: CheckReport): SystemInfo {
  const c = capsOf(r);
  return { ...info, hwHevc: info.hwHevc && c.hwHevc, hwH264: (info.hwH264 ?? true) && c.hwH264, x265: c.x265, x264: c.x264, hasVmaf: info.hasVmaf && c.vmaf };
}

export function capsFromInfo(info: SystemInfo): Caps {
  return { hwHevc: info.hwHevc, hwH264: info.hwH264 ?? info.hwHevc, x265: info.x265 ?? true, x264: info.x264 ?? true, vmaf: info.hasVmaf };
}

/** 현재 설정이 이 Mac에서 불가능하면 이유를 돌려준다 */
export function modeProblem(s: Pick<UiSettings, "encodeMode" | "codec">, c: Caps): string | null {
  const fix = ` — 출력 설정 "이 Mac" > "추천 설정 적용"으로 바꿀 수 있습니다`;
  if (s.encodeMode === "auto") {
    if (!c.hwHevc) return `자동 화질은 하드웨어 HEVC 인코더가 필요한데 이 Mac에서 동작하지 않습니다${fix}`;
    if (!c.vmaf) return `자동 화질은 화질 분석(VMAF)이 필요한데 이 ffmpeg에서 동작하지 않습니다${fix}`;
  }
  if (s.encodeMode === "software" && !c.x265) return `소프트웨어 2-pass는 x265가 필요한데 이 앱의 ffmpeg에는 없습니다${fix}`;
  if (s.encodeMode === "fixed") {
    const ok = { hevc_videotoolbox: c.hwHevc, h264_videotoolbox: c.hwH264, libx265: c.x265, libx264: c.x264 }[s.codec];
    if (ok === false) return `선택한 코덱(${s.codec})을 이 Mac에서 쓸 수 없습니다${fix}`;
  }
  return null;
}

export function formatBytes(n: number): string {
  if (n >= 1024 ** 4) return `${(n / 1024 ** 4).toFixed(1)}TB`;
  if (n >= 1024 ** 3) return `${Math.round(n / 1024 ** 3)}GB`;
  return `${Math.round(n / 1024 ** 2)}MB`;
}

const major = (v: string) => Number.parseInt(v.split(".")[0] ?? "", 10);
const firstLine = (s: string | null) => (s ?? "").split("\n").filter(Boolean).pop() ?? "";

/** 점검 결과를 화면에 보일 항목으로 */
export function checkRows(r: CheckReport, opts: { askEachTime: boolean; notification: boolean | null }): CheckRow[] {
  const rows: CheckRow[] = [];
  const c = capsOf(r);
  const old = major(r.osVersion) < BUNDLE_MIN_MACOS;
  rows.push({ id: "os", level: "ok", title: "macOS", detail: r.osVersion || "알 수 없음" });

  if (r.ffmpegVersion) {
    const ver = r.ffmpegVersion.replace(/^ffmpeg version\s+/, "").split(" ")[0];
    rows.push(
      r.bundled
        ? { id: "ffmpeg", level: "ok", title: "ffmpeg (영상 처리)", detail: `앱에 포함됨 · ${ver}` }
        : { id: "ffmpeg", level: "warn", title: "ffmpeg (영상 처리)", detail: `시스템 설치본 사용 중 · ${ver}`, hint: "앱에 포함된 ffmpeg가 없어 Homebrew 등에 설치된 것을 씁니다. 기능이 다를 수 있으니 앱을 다시 설치하는 것을 권장합니다." },
    );
  } else {
    rows.push({
      id: "ffmpeg",
      level: "fail",
      title: "ffmpeg (영상 처리)",
      detail: `실행할 수 없음${firstLine(r.ffmpegError) ? ` · ${firstLine(r.ffmpegError)}` : ""}`,
      hint:
        r.bundled && old
          ? `이 앱에 포함된 ffmpeg는 macOS ${BUNDLE_MIN_MACOS} 이상용입니다. macOS를 업데이트하거나 이 macOS에 맞는 판을 받아 주세요.`
          : "구성요소가 손상되었습니다. 앱을 다시 설치해 주세요.",
    });
  }
  rows.push(
    r.ffprobeOk
      ? { id: "ffprobe", level: "ok", title: "ffprobe (파일 정보 읽기)", detail: "동작함" }
      : { id: "ffprobe", level: "fail", title: "ffprobe (파일 정보 읽기)", detail: "실행할 수 없음", hint: "영상 파일을 넣을 수 없습니다. 앱을 다시 설치해 주세요." },
  );
  if (!r.ffmpegVersion) return rows; // 나머지는 ffmpeg가 있어야 의미가 있다

  const sw = c.x265 || c.x264;
  rows.push(
    c.hwHevc
      ? { id: "hevc", level: "ok", title: "하드웨어 H.265 인코딩", detail: "동작함 (기본 방식)" }
      : {
          id: "hevc",
          level: c.hwH264 || sw ? "warn" : "fail",
          title: "하드웨어 H.265 인코딩",
          detail: `쓸 수 없음${firstLine(r.hevcError) ? ` · ${firstLine(r.hevcError)}` : ""}`,
          hint: c.hwH264
            ? "하드웨어 H.264로 인코딩합니다 (같은 화질에 파일이 더 큼)."
            : sw
              ? "소프트웨어 인코딩만 가능합니다 (매우 느림)."
              : "이 Mac에서는 인코딩할 수 없습니다.",
        },
  );
  rows.push(
    c.hwH264
      ? { id: "h264", level: "ok", title: "하드웨어 H.264 인코딩", detail: "동작함" }
      : { id: "h264", level: "info", title: "하드웨어 H.264 인코딩", detail: "쓸 수 없음" },
  );
  rows.push(
    c.x265
      ? { id: "sw", level: "ok", title: "소프트웨어 인코더 (x265 · x264)", detail: c.x264 ? "둘 다 있음" : "x265만 있음" }
      : { id: "sw", level: "info", title: "소프트웨어 인코더 (x265 · x264)", detail: c.x264 ? "x264만 있음" : "포함되지 않음", hint: "\"소프트웨어 2-pass\" 방식은 숨겨집니다. 하드웨어 인코딩에는 영향이 없습니다." },
  );
  rows.push(
    c.vmaf
      ? { id: "vmaf", level: "ok", title: "화질 분석 (VMAF)", detail: `동작함 · 시험 점수 ${r.vmafScore!.toFixed(1)}` }
      : {
          id: "vmaf",
          level: "warn",
          title: "화질 분석 (VMAF)",
          detail: r.vmafScore !== null ? `점수가 비정상 (${r.vmafScore.toFixed(1)})` : `쓸 수 없음${firstLine(r.vmafError) ? ` · ${firstLine(r.vmafError)}` : ""}`,
          hint: "\"자동 화질\" 대신 고정 비트레이트로 인코딩합니다.",
        },
  );
  if (!r.encoders.includes("aac"))
    rows.push({ id: "aac", level: "warn", title: "AAC 오디오 인코더", detail: "없음", hint: "음악을 넣은 영상을 만들 수 없습니다. 앱을 다시 설치해 주세요." });

  if (opts.askEachTime) rows.push({ id: "out", level: "info", title: "출력 폴더", detail: "매번 저장 위치를 묻습니다" });
  else if (r.outError) rows.push({ id: "out", level: "fail", title: "출력 폴더", detail: `${r.outDir ?? ""} · ${r.outError}`, hint: "출력 설정 > 저장에서 다른 폴더를 고르세요." });
  else if (r.outDir) {
    const free = r.outFreeBytes;
    const low = free !== null && free < LOW_FREE_BYTES;
    rows.push({
      id: "out",
      level: low ? "warn" : "ok",
      title: "출력 폴더",
      detail: `쓰기 가능${free !== null ? ` · 남은 용량 ${formatBytes(free)}` : ""}`,
      hint: low ? "긴 영상은 공간이 부족할 수 있습니다. 공간을 비우거나 다른 폴더를 고르세요." : undefined,
    });
  }

  if (opts.notification !== null)
    rows.push(
      opts.notification
        ? { id: "notify", level: "ok", title: "완료 알림", detail: "허용됨" }
        : { id: "notify", level: "info", title: "완료 알림", detail: "꺼져 있음", hint: "인코딩이 끝났을 때 알림을 받으려면 시스템 설정 > 알림 > MiniCut에서 허용하세요." },
    );
  return rows;
}

export function worstLevel(rows: CheckRow[]): Level {
  const order: Level[] = ["ok", "info", "warn", "fail"];
  return rows.reduce<Level>((w, r) => (order.indexOf(r.level) > order.indexOf(w) ? r.level : w), "ok");
}
