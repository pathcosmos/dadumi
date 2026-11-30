/** 프로젝트 데이터 모델. UI는 이 JSON만 만들고, 명령 생성기가 ffmpeg 인자로 변환한다. */

export interface Segment {
  /** 남길 구간 시작/끝 (초) */
  start: number;
  end: number;
}

import type { ClipColorStyle, ColorStats } from "./color";

/** 원본 영상 규격 (파일을 넣을 때 ffprobe로 확인). 출력 규격과 같으면 크기·색 범위 맞추기(scale/pad)를 건너뛴다 */
export interface SourceFormat {
  width?: number;
  height?: number;
  /** 색 범위: tv(리미티드) / pc(풀레인지). 모르면 없음 */
  colorRange?: "tv" | "pc";
  /** 화소 비율 (예: "1:1") */
  sar?: string;
  /** 표시 회전(도). ffmpeg가 이만큼 돌려서 디코딩한다 */
  rotation?: number;
}

/** 원본 규격만 골라낸다 (없는 값은 넣지 않는다) */
export function sourceFormat(c: SourceFormat): SourceFormat {
  return {
    ...(c.width !== undefined ? { width: c.width } : {}),
    ...(c.height !== undefined ? { height: c.height } : {}),
    ...(c.colorRange ? { colorRange: c.colorRange } : {}),
    ...(c.sar ? { sar: c.sar } : {}),
    ...(c.rotation !== undefined ? { rotation: c.rotation } : {}),
  };
}

export interface ClipRef extends SourceFormat {
  path: string;
  /** 파일별 색 통계 (색 보정 "자동"일 때 이 값으로 고정 보정) */
  colorStats?: ColorStats;
  /** 파일별 색 스타일 지정 (없으면 프로젝트 설정을 따름, "none"이면 이 파일은 보정 없음) */
  colorStyle?: ClipColorStyle;
  /** 컴파운드 id: 같은 id의 클립들은 색 보정 값 하나를 함께 쓴다 (구성원 통계를 사용 길이로 가중 평균) */
  compound?: string;
  /** 원본에 소리가 있는지 (원본 소리를 유지할 때 필요. 모르면 없는 것으로 본다) */
  hasAudio?: boolean;
  /** ffprobe로 얻은 원본 길이(초). 구간 검증용 */
  duration: number;
  /** 남길 구간들. 비어 있으면 전체를 사용 */
  segments: Segment[];
}

export interface MusicRef {
  path: string;
  duration: number;
  /** 곡 전체의 소리 크기(통합 라우드니스, LUFS). 음악 크기 맞추기에 쓴다 */
  loudness?: number;
  /** 시작곡: 영상 맨 처음에 이 곡이 나온다 (목록에서 하나만) */
  first?: boolean;
}

export type VideoCodec = "h264_videotoolbox" | "hevc_videotoolbox" | "libx264" | "libx265";
/** none: 보정 없음 / auto: 파일마다 분석한 고정 보정 / lut: 지정한 .cube LUT 적용 */
export type ColorMode = "none" | "auto" | "lut";

/** 프레임레이트 식으로 받는 모양: 정수 또는 정수/정수 (ffprobe의 r_frame_rate, 예: "60000/1001") */
const FPS_EXPR = /^[1-9]\d{0,6}(\/[1-9]\d{0,6})?$/;
/**
 * 프레임레이트 식이 숫자 모양일 때만 돌려준다. 이 값은 ffmpeg 필터 그래프(`fps=…`)에 그대로 들어가므로,
 * 프로젝트 파일 등에서 온 다른 문자열(`,`나 `;`로 필터를 덧붙이는 것)은 버린다.
 */
export const safeFpsExpr = (e: unknown): string | undefined => (typeof e === "string" && FPS_EXPR.test(e) ? e : undefined);

export interface OutputSettings {
  path: string;
  width: number;
  height: number;
  fps: number;
  /** 정확한 프레임레이트 식 (예: "60000/1001"). 있으면 fps 대신 필터에 사용해 원본과 똑같이 맞춘다 */
  fpsExpr?: string;
  codec: VideoCodec;
  /** 비디오 비트레이트 (Mbps) */
  videoBitrateMbps: number;
  audioBitrateKbps: number;
  color: ColorMode;
  /** 자동 보정 강도 0~1 */
  colorStrength?: number;
  /** 자동 보정 스타일 (추천/자연스럽게/표준/선명하게/야간) */
  colorStyle?: import("./color").ColorStyle;
  /** color가 "lut"일 때 적용할 .cube 파일 */
  lutPath?: string;
  /** 영상 시작에서 음악 페이드인 길이(초). 없으면 0 */
  musicFadeInSec?: number;
  /** 영상 끝에서 음악 페이드아웃 길이(초) */
  musicFadeOutSec: number;
  /** 음악이 영상보다 짧으면 처음 곡부터 반복해서 채운다 (false면 남는 부분은 무음) */
  musicRepeat?: boolean;
  /** 있으면 음악을 이 seed로 섞은 순서로 깐다 (같은 곡이 이어지지 않게, 바퀴마다 모든 곡 한 번씩) */
  musicShuffle?: number;
  /** 원본 영상의 소리: drop(빼기, 기본) / keep(유지 — 음악이 있으면 섞는다) */
  originalAudio?: "drop" | "keep";
  /** 원본 소리 크기 (1 = 그대로) */
  originalVolume?: number;
  /** 음악 크기 (1 = 그대로) */
  musicVolume?: number;
  /** 곡마다 소리 크기를 같은 수준(MUSIC_TARGET_LUFS)으로 맞춘다 */
  musicNormalize?: boolean;
  /** 하드웨어(VideoToolbox) 품질 모드 값(-q:v, 높을수록 고화질). 지정하면 비트레이트 대신 사용 */
  vtQuality?: number;
  /** 지정하면 작업 시작 시 영상을 분석해 vtQuality를 자동으로 정한다 */
  autoQuality?: AutoQuality;
  /** 소프트웨어 코덱(libx264/libx265)에서 2-pass 인코딩 */
  multiPass?: boolean;
  /** 10bit로 인코딩 (HEVC 계열). 기본 true */
  tenBit?: boolean;
  /**
   * 동시 인코딩 수: 2 이상이면 타임라인을 나눠 하드웨어 인코더 여러 개로 동시에 인코딩한 뒤 재인코딩 없이 이어 붙인다
   * (결과는 한 번에 인코딩한 것과 같다). 큐에 넣을 때 이 Mac에서 재 보고 빠를 때만 정한다.
   */
  parallel?: number;
}

export interface AutoQuality {
  /** 목표 VMAF (예: 93) */
  targetVmaf: number;
  /** 평균 비트레이트 상한 (Mbps) */
  capMbps: number;
}

export interface Project {
  clips: ClipRef[];
  /** 순서대로 이어붙여 영상 길이에 맞게 자른다. 원본 음성은 항상 제거. */
  music: MusicRef[];
  output: OutputSettings;
}

export const DEFAULT_OUTPUT: Omit<OutputSettings, "path"> = {
  width: 3840,
  height: 2160,
  fps: 30000 / 1001,
  codec: "hevc_videotoolbox",
  videoBitrateMbps: 40,
  audioBitrateKbps: 320,
  color: "auto",
  musicFadeOutSec: 3,
  tenBit: true,
};
