import { useCallback, useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cutGain, type CutPreview } from "../core/trackPreview";

/** 지금 듣고 있는 곡: 곡 전체(full) 또는 잘리는 곳 듣기(cut) */
export interface TrackPlay {
  id: string;
  mode: "full" | "cut";
  /** 곡 안의 지금 위치(초) */
  at: number;
  /** 곡 길이(초) */
  dur: number;
  cut?: CutPreview;
}

/**
 * 음악 목록의 곡 미리듣기: 플레이어 하나로 한 번에 한 곡만 들려준다.
 * level은 곡의 크기(0~1), 재생 중 바뀌면(크기 맞추기를 켜고 끔) 바로 따른다.
 */
export function useTrackPreview(level: (id: string) => number) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [play, setPlay] = useState<TrackPlay | null>(null);
  const cur = useRef<TrackPlay | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  /** 파일을 여는 중이면 열린 뒤 갈 위치 */
  const want = useRef<number | null>(null);

  const get = () => {
    if (!audio.current) {
      const a = new Audio();
      a.preload = "auto";
      a.addEventListener("loadedmetadata", () => {
        const w = want.current;
        want.current = null;
        if (w != null) a.currentTime = w;
      });
      audio.current = a;
    }
    return audio.current;
  };

  const set = (p: TrackPlay | null) => {
    cur.current = p;
    setPlay(p);
  };

  const stop = useCallback(() => {
    const a = audio.current;
    if (a && !a.paused) a.pause();
    set(null);
  }, []);

  /** 곡을 at초부터(잘리는 곳 듣기면 그 구간을) 들려준다. 다른 곡이 나오고 있었으면 바꾼다 */
  const start = useCallback((t: { id: string; path: string; duration: number }, opts: { at?: number; cut?: CutPreview } = {}) => {
    const a = get();
    const at = opts.cut ? opts.cut.from : (opts.at ?? 0);
    const src = convertFileSrc(t.path);
    const p: TrackPlay = { id: t.id, mode: opts.cut ? "cut" : "full", at, dur: t.duration, cut: opts.cut };
    a.volume = Math.min(1, Math.max(0, levelRef.current(t.id) * (opts.cut ? cutGain(at, opts.cut) : 1)));
    if (a.getAttribute("src") !== src) {
      want.current = at;
      a.src = src;
    } else if (a.readyState >= 1) a.currentTime = at;
    else want.current = at;
    // 누른 순간에 재생을 시작한다 (자동 재생 제한을 피해 사용자 동작 안에서)
    // 열 수 없으면 멈춘 표시로 (곧바로 다른 곡을 눌러 앞 재생이 취소된 경우는 그대로)
    void a.play().catch(() => cur.current === p && set(null));
    set(p);
  }, []);

  /** 듣고 있는 곡 안에서 위치 옮기기 (잘리는 곳 듣기였으면 곡 전체 듣기로) */
  const seek = useCallback((at: number) => {
    const a = audio.current;
    const p = cur.current;
    if (!a || !p) return;
    if (a.readyState >= 1) a.currentTime = at;
    else want.current = at;
    set({ ...p, mode: "full", cut: undefined, at });
    if (a.paused) void a.play().catch(() => {});
  }, []);

  // 재생 중 화면 갱신마다: 위치 표시, 잘리는 곳 페이드·멈춤, 크기 따라가기
  useEffect(() => {
    if (!play) return;
    let id = 0;
    const tick = () => {
      const a = audio.current;
      const p = cur.current;
      if (!a || !p) return;
      const at = a.currentTime;
      if (p.cut && at >= p.cut.to) return stop();
      if (a.ended) return stop();
      a.volume = Math.min(1, Math.max(0, levelRef.current(p.id) * (p.cut ? cutGain(at, p.cut) : 1)));
      if (Math.abs(at - p.at) > 0.04) set({ ...p, at });
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [play?.id, play?.mode, stop]); // eslint-disable-line react-hooks/exhaustive-deps

  // 닫을 때 소리를 끄고 파일을 놓는다
  useEffect(
    () => () => {
      const a = audio.current;
      if (!a) return;
      a.pause();
      a.removeAttribute("src");
      a.load();
    },
    [],
  );

  return { play, start, stop, seek };
}
