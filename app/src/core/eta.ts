import { resolveSegments } from "./buildCommand";
import type { Job } from "./queue";
import type { Project } from "./project";
import { nsT } from "../i18n";

const t = nsT("engine");

/** 측정값 기본: 4K 원본 기준 실시간의 약 1.85배 처리, 자동 화질 분석 약 70초 (M4 Max 측정) */
export const DEFAULT_SPEED = 1.8;
export const DEFAULT_ANALYSIS_SEC = 70;

export const projectDuration = (p: Project) => resolveSegments(p.clips).reduce((a, s) => a + s.seg.end - s.seg.start, 0);

/** 완료된 작업들로 배운 처리 속도(영상 초 / 실제 초)와 분석 시간. 없으면 기본값 */
export function learnedSpeed(jobs: Job[]): { speed: number; analysis: number } {
  const done = jobs.filter((j) => j.status === "done" && j.encodeStartedAt !== undefined && j.finishedAt !== undefined && j.finishedAt > j.encodeStartedAt);
  const speeds = done.map((j) => projectDuration(j.project) / ((j.finishedAt! - j.encodeStartedAt!) / 1000)).filter((x) => x > 0.05 && x < 50);
  const analyses = done.filter((j) => j.startedAt !== undefined && j.encodeStartedAt! - j.startedAt > 5000).map((j) => (j.encodeStartedAt! - j.startedAt!) / 1000);
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return { speed: speeds.length ? avg(speeds) : DEFAULT_SPEED, analysis: analyses.length ? avg(analyses) : DEFAULT_ANALYSIS_SEC };
}

/** 작업 하나의 남은 시간(초). 끝난 작업은 0. 큐에 넣을 때 잰 속도가 있으면 그것을 쓴다 */
export function remainingSec(j: Job, learnedAll: { speed: number; analysis: number }, now: number): number {
  if (j.status === "done" || j.status === "failed" || j.status === "cancelled") return 0;
  const learned = j.expectedSpeed ? { ...learnedAll, speed: j.expectedSpeed } : learnedAll;
  const dur = projectDuration(j.project);
  const needsAnalysis = !!j.project.output.autoQuality && j.project.output.vtQuality === undefined;
  if (j.status === "queued") return (needsAnalysis ? learned.analysis : 0) + dur / learned.speed;
  if (j.phase === "analyzing") {
    const spent = j.startedAt !== undefined ? (now - j.startedAt) / 1000 : 0;
    return Math.max(5, learned.analysis - spent) + dur / learned.speed;
  }
  // 인코딩 중: 실제 진행 속도로 추정 (초반 2%까지는 배운 속도 사용)
  const passes = j.project.output.multiPass && /^libx26/.test(j.project.output.codec) ? 2 : 1;
  if (j.encodeStartedAt !== undefined && j.ratio > 0.02) {
    const elapsed = (now - j.encodeStartedAt) / 1000;
    return (elapsed / j.ratio) * (1 - j.ratio);
  }
  return ((dur / learned.speed) * passes) * (1 - j.ratio);
}

/** 예상 출력 크기(바이트): 자동 화질은 상한 기준 최대치, 고정 비트레이트는 그 값 기준 (+오디오) */
export function estimatedBytes(p: Project): { bytes: number; upTo: boolean } {
  const dur = projectDuration(p);
  const o = p.output;
  const mbps = o.autoQuality && o.vtQuality === undefined ? o.autoQuality.capMbps : o.vtQuality !== undefined ? (o.autoQuality?.capMbps ?? o.videoBitrateMbps) : o.videoBitrateMbps;
  const audio = p.music.length ? o.audioBitrateKbps / 1000 : 0;
  return { bytes: ((mbps + audio) * 1e6 * dur) / 8, upTo: !!o.autoQuality };
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return t("duration.sec", { s });
  const m = Math.round(s / 60);
  if (m < 60) return t("duration.min", { m });
  return t("duration.hourMin", { h: Math.floor(m / 60), m: m % 60 });
}

export function formatBytes(b: number): string {
  return b >= 1e9 ? t("bytes.gb", { n: (b / 1e9).toFixed(1) }) : t("bytes.mb", { n: Math.max(1, Math.round(b / 1e6)) });
}
