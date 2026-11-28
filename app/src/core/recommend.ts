import type { UiSettings } from "./editor";
import { nsT } from "../i18n";

const t = nsT("queue");

/** 실행 중인 Mac의 자원과 사용 가능한 인코더 */
export interface SystemInfo {
  chip: string;
  cores: number;
  memoryGb: number;
  appleSilicon: boolean;
  /** hevc_videotoolbox 사용 가능 */
  hwHevc: boolean;
  /** h264_videotoolbox 사용 가능 (없으면 hwHevc와 같다고 봄) */
  hwH264?: boolean;
  /** 이 ffmpeg에 x265 / x264가 있는지 (LGPL 빌드에는 없음, 없으면 있다고 봄) */
  x265?: boolean;
  x264?: boolean;
  /** libvmaf 필터 사용 가능 (자동 화질 분석에 필요) */
  hasVmaf: boolean;
}

export interface Recommendation {
  settings: Pick<UiSettings, "encodeMode" | "codec">;
  /** 화면에 보여 줄 한 줄 설명 */
  summary: string;
}

/**
 * 하드웨어에 맞는 추천 인코딩 방식.
 * 측정 결과(M4 Max): 하드웨어 HEVC 품질 모드가 x265 2-pass와 같은 화질을 약 12배 빠르게 냈고,
 * 병행 인코딩은 원본 디코딩이 병목이라 이득이 없었다.
 */
export function recommend(info: SystemInfo): Recommendation {
  const hw = t("recommend.hardware", { chip: info.chip, count: info.cores, memory: info.memoryGb });
  const sum = (k: "autoHevc" | "fixedHevc" | "fixedH264" | "softwareX265" | "softwareH264" | "none") => `${hw} — ${t(`recommend.${k}`)}`;
  if (info.hwHevc && info.hasVmaf) return { settings: { encodeMode: "auto", codec: "hevc_videotoolbox" }, summary: sum("autoHevc") };
  if (info.hwHevc) return { settings: { encodeMode: "fixed", codec: "hevc_videotoolbox" }, summary: sum("fixedHevc") };
  if (info.hwH264 ?? false) return { settings: { encodeMode: "fixed", codec: "h264_videotoolbox" }, summary: sum("fixedH264") };
  if (info.x265 ?? true) return { settings: { encodeMode: "software", codec: "libx265" }, summary: sum("softwareX265") };
  if (info.x264 ?? true) return { settings: { encodeMode: "fixed", codec: "libx264" }, summary: sum("softwareH264") };
  return { settings: { encodeMode: "fixed", codec: "h264_videotoolbox" }, summary: sum("none") };
}
