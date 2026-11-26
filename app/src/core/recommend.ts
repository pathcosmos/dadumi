import type { UiSettings } from "./editor";

/** 실행 중인 Mac의 자원과 사용 가능한 인코더 */
export interface SystemInfo {
  chip: string;
  cores: number;
  memoryGb: number;
  appleSilicon: boolean;
  /** hevc_videotoolbox 사용 가능 */
  hwHevc: boolean;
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
  const hw = `${info.chip} · ${info.cores}코어 · ${info.memoryGb}GB`;
  if (info.hwHevc && info.hasVmaf)
    return { settings: { encodeMode: "auto", codec: "hevc_videotoolbox" }, summary: `${hw} — 하드웨어 HEVC + 영상별 자동 화질 분석` };
  if (info.hwHevc)
    return { settings: { encodeMode: "fixed", codec: "hevc_videotoolbox" }, summary: `${hw} — 하드웨어 HEVC (화질 분석 필터 없음, 고정 비트레이트)` };
  return {
    settings: { encodeMode: "software", codec: "libx265" },
    summary: `${hw} — 하드웨어 HEVC 인코더 없음, 소프트웨어 x265 2-pass (느림)`,
  };
}
