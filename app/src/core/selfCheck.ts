import type { UiSettings } from "./editor";
import { isPermissionError } from "./permissions";
import type { SystemInfo } from "./recommend";
import { nsT } from "../i18n";

const t = nsT("queue");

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
  /**
   * 화면에서 덧붙임: 앱을 켤 때의 자동 점검에서 출력 폴더 확인을 미뤘음.
   * 출력 폴더가 macOS가 허용을 묻는 곳(외장·네트워크 드라이브, 문서·데스크탑·다운로드)이면 켜자마자 묻지 않도록 건드리지 않는다
   */
  outDeferred?: boolean;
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
  // " — " 앞은 이유, 뒤는 고치는 방법 (환경 점검 창은 앞부분만 보인다). 구분자는 모든 언어에서 같다
  const withFix = (reason: string) => `${reason} — ${t("modeProblem.fix")}`;
  if (s.encodeMode === "auto") {
    if (!c.hwHevc) return withFix(t("modeProblem.autoNeedsHevc"));
    if (!c.vmaf) return withFix(t("modeProblem.autoNeedsVmaf"));
  }
  if (s.encodeMode === "software" && !c.x265) return withFix(t("modeProblem.softwareNeedsX265"));
  if (s.encodeMode === "fixed") {
    const ok = { hevc_videotoolbox: c.hwHevc, h264_videotoolbox: c.hwH264, libx265: c.x265, libx264: c.x264 }[s.codec];
    if (ok === false) return withFix(t("modeProblem.codecUnavailable", { codec: s.codec }));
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
/** "쓸 수 없음 · <오류 마지막 줄>" */
const withError = (status: string, err: string | null) => (firstLine(err) ? `${status} · ${firstLine(err)}` : status);

/** 점검 결과를 화면에 보일 항목으로 */
export function checkRows(r: CheckReport, opts: { askEachTime: boolean; notification: boolean | null }): CheckRow[] {
  const rows: CheckRow[] = [];
  const c = capsOf(r);
  const old = major(r.osVersion) < BUNDLE_MIN_MACOS;
  rows.push({ id: "os", level: "ok", title: "macOS", detail: r.osVersion || t("check.unknown") });

  if (r.ffmpegVersion) {
    const ver = r.ffmpegVersion.replace(/^ffmpeg version\s+/, "").split(" ")[0];
    rows.push(
      r.bundled
        ? { id: "ffmpeg", level: "ok", title: t("check.ffmpeg.title"), detail: t("check.ffmpeg.bundled", { version: ver }) }
        : { id: "ffmpeg", level: "warn", title: t("check.ffmpeg.title"), detail: t("check.ffmpeg.system", { version: ver }), hint: t("check.ffmpeg.systemHint") },
    );
  } else {
    rows.push({
      id: "ffmpeg",
      level: "fail",
      title: t("check.ffmpeg.title"),
      detail: withError(t("check.cannotRun"), r.ffmpegError),
      hint: r.bundled && old ? t("check.ffmpeg.oldMacos", { version: BUNDLE_MIN_MACOS }) : t("check.ffmpeg.damaged"),
    });
  }
  rows.push(
    r.ffprobeOk
      ? { id: "ffprobe", level: "ok", title: t("check.ffprobe.title"), detail: t("check.works") }
      : { id: "ffprobe", level: "fail", title: t("check.ffprobe.title"), detail: t("check.cannotRun"), hint: t("check.ffprobe.hint") },
  );
  if (!r.ffmpegVersion) return rows; // 나머지는 ffmpeg가 있어야 의미가 있다

  const sw = c.x265 || c.x264;
  rows.push(
    c.hwHevc
      ? { id: "hevc", level: "ok", title: t("check.hevc.title"), detail: t("check.hevc.works") }
      : {
          id: "hevc",
          level: c.hwH264 || sw ? "warn" : "fail",
          title: t("check.hevc.title"),
          detail: withError(t("check.unavailable"), r.hevcError),
          hint: c.hwH264 ? t("check.hevc.useH264") : sw ? t("check.hevc.softwareOnly") : t("check.hevc.none"),
        },
  );
  rows.push(
    c.hwH264
      ? { id: "h264", level: "ok", title: t("check.h264.title"), detail: t("check.works") }
      : { id: "h264", level: "info", title: t("check.h264.title"), detail: t("check.unavailable") },
  );
  rows.push(
    c.x265
      ? { id: "sw", level: "ok", title: t("check.sw.title"), detail: c.x264 ? t("check.sw.both") : t("check.sw.x265Only") }
      : { id: "sw", level: "info", title: t("check.sw.title"), detail: c.x264 ? t("check.sw.x264Only") : t("check.sw.none"), hint: t("check.sw.hint") },
  );
  rows.push(
    c.vmaf
      ? { id: "vmaf", level: "ok", title: t("check.vmaf.title"), detail: t("check.vmaf.works", { score: r.vmafScore!.toFixed(1) }) }
      : {
          id: "vmaf",
          level: "warn",
          title: t("check.vmaf.title"),
          detail: r.vmafScore !== null ? t("check.vmaf.badScore", { score: r.vmafScore.toFixed(1) }) : withError(t("check.unavailable"), r.vmafError),
          hint: t("check.vmaf.hint"),
        },
  );
  if (!r.encoders.includes("aac"))
    rows.push({ id: "aac", level: "warn", title: t("check.aac.title"), detail: t("check.aac.missing"), hint: t("check.aac.hint") });

  if (opts.askEachTime) rows.push({ id: "out", level: "info", title: t("check.out.title"), detail: t("check.out.askEachTime") });
  else if (r.outDeferred) rows.push({ id: "out", level: "info", title: t("check.out.title"), detail: `${r.outDir ?? ""} · ${t("check.out.deferred")}` });
  else if (r.outError)
    rows.push({
      id: "out",
      level: "fail",
      title: t("check.out.title"),
      detail: `${r.outDir ?? ""} · ${r.outError}`,
      hint: isPermissionError(r.outError) ? t("permission.hint") : t("check.out.errorHint"),
    });
  else if (r.outDir) {
    const free = r.outFreeBytes;
    const low = free !== null && free < LOW_FREE_BYTES;
    rows.push({
      id: "out",
      level: low ? "warn" : "ok",
      title: t("check.out.title"),
      detail: free !== null ? t("check.out.writableFree", { free: formatBytes(free) }) : t("check.out.writable"),
      hint: low ? t("check.out.lowHint") : undefined,
    });
  }

  if (opts.notification !== null)
    rows.push(
      opts.notification
        ? // macOS에서는 알림 플러그인이 실제 설정과 상관없이 항상 "허용"이라고 답한다 (사용자가 꺼도 앱은 알 수 없음)
          { id: "notify", level: "info", title: t("check.notify.title"), detail: t("check.notify.system"), hint: t("check.notify.hint") }
        : { id: "notify", level: "info", title: t("check.notify.title"), detail: t("check.notify.off"), hint: t("check.notify.hint") },
    );
  return rows;
}

export function worstLevel(rows: CheckRow[]): Level {
  const order: Level[] = ["ok", "info", "warn", "fail"];
  return rows.reduce<Level>((w, r) => (order.indexOf(r.level) > order.indexOf(w) ? r.level : w), "ok");
}
