import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { formatTime, timeline, type Clips, type MusicItem } from "../core/editor";
import { blockAt, boundaries, pieceKey, unitName, units, type PieceKey } from "../core/compound";
import { firstSong, layoutMusic } from "../core/musicLayout";
import { musicFades } from "../core/buildCommand";
import { dbToGain, fadeAt, musicAt, previewLevels } from "../core/musicPreview";
import { pickThumb, stripTiles, thumbPath, type ThumbSet } from "../core/thumbs";
import { unplayable, type ProxyProgress } from "../core/proxy";
import { Wave } from "./Wave";
import { color } from "./ClipList";
import { useTranslation } from "react-i18next";
import { TimeField } from "./TimeField";

/** fps를 모를 때의 한 프레임 */
const FRAME = 1 / 30;
/** 미리보기 플레이어 수: 지금 조각 + 앞뒤 조각을 미리 열어 둔다 (파일 경계에서 끊김 없이) */
const SLOTS = 3;
type Slot = { path: string | null; block: number };
type Pending = { source: number; play: boolean; fast?: boolean };
/** 끌기를 멈추고 이만큼 지나면 정확한 프레임으로 다시 맞춘다 (ms) */
const SETTLE_MS = 120;
/**
 * 끄는 중 한 번에 이만큼(초) 넘게 건너뛸 때만 빠른 이동을 쓴다. WebKit 측정(4K60 HEVC, 키프레임 간격 2초):
 * 3초씩 건너뛰면 정확한 이동은 초당 10장·화면이 18초 뒤처짐, 빠른 이동은 초당 55장·1초 이내.
 * 0.15초 이하로 천천히 끌 때는 빠른 이동이 같은 키프레임에 머물러 오히려 나빠서 정확한 이동을 쓴다.
 */
const FAST_OVER = 0.4;
/** 끌 때 경계·표시에 붙는 거리 (px) */
const SNAP_PX = 6;
/** 재생 중 음악이 영상과 이만큼(초) 넘게 어긋나면 다시 맞춘다 */
const MUSIC_DRIFT = 0.3;

/**
 * 영상 v를 원본 위치로. fast면 가까운 키프레임으로(가능할 때), force면 위치가 같아 보여도 정확히 다시 이동.
 * 빠른 이동 뒤 WebKit의 currentTime은 실제 보이는 키프레임이 아니라 요청한 위치를 돌려주고, 같은 값으로 다시 이동하면
 * "이미 거기 있음"으로 보고 건너뛴다(앱에서 확인: 37.42초를 요청하면 36초 키프레임이 남고 재생도 거기서 시작).
 * 그래서 다시 맞출 때는 0.1ms 옆(같은 프레임)으로 이동해 실제로 정확한 이동이 일어나게 한다.
 */
function moveTo(v: HTMLVideoElement, source: number, fast: boolean, force: boolean) {
  const same = Math.abs(v.currentTime - source) <= 1e-3;
  if (fast && typeof v.fastSeek === "function") {
    if (!same) v.fastSeek(source);
  } else if (force) v.currentTime = Math.abs(v.currentTime - source) < 1e-5 ? source + 1e-4 : source;
  else if (!same) v.currentTime = source;
}

/** 메뉴(재생/편집)에서 부르는 동작 */
export interface EditorHandle {
  togglePlay(): void;
  /** 재생 중이면 멈춘다 (음악 목록에서 곡을 들을 때) */
  pause(): void;
  split(): void;
  deleteSelected(): void;
  mergeSelected(): void;
  selectAll(): void;
  clearSelection(): void;
  markIn(): void;
  markOut(): void;
  cutRange(): void;
  goStart(): void;
  goEnd(): void;
  /** 지금 보고 있는 파일과 원본 시각 */
  current(): { clipId: string; source: number } | null;
  /** 타임라인에서 선택한 조각들이 속한 파일 (중복 없이, 타임라인 순서) */
  selectedClipIds(): string[];
}

export interface EditorProps {
  clips: Clips;
  music: MusicItem[];
  musicRepeat: boolean;
  /** 있으면 음악을 이 seed로 섞은 순서로 */
  musicSeed?: number;
  /** 음악 페이드인/아웃(초): 음악 트랙에 표시 */
  musicFadeIn: number;
  musicFadeOut: number;
  /** 음악 파형 (경로 → 곡 전체의 최대 소리 크기) */
  peaks?: Record<string, Uint8Array>;
  /** 필름스트립 썸네일 (경로 → 키프레임 그림들, 만들 수 없었으면 null) */
  thumbs?: Record<string, ThumbSet | null>;
  /** 미리보기용 사본 (원본 경로 → 사본 파일, null: 없음). 끄는 동안 겹쳐 보여 주고, 원본을 재생할 수 없으면 사본으로 재생 */
  proxies?: Record<string, string | null>;
  /** 만드는 중인 사본의 진행 */
  proxyProgress?: Record<string, ProxyProgress>;
  /** 원본 소리를 유지하는지 (음악 트랙 이름에 표시) */
  keepOriginal?: boolean;
  /** 미리보기 재생의 소리 크기 (인코딩과 같게): 원본·음악 크기, 곡마다 크기 맞추기(dB, 경로별) */
  audioMix?: { originalVolume: number; musicVolume: number; gainDb: Record<string, number> };
  missing: Set<string>;
  seek: { time: number; nonce: number } | null;
  onSplit: (t: number) => void;
  onDeletePieces: (keys: PieceKey[]) => void;
  onMergePieces: (keys: PieceKey[]) => void;
  onMergeAll: () => void;
  canMergeAll: boolean;
  onCutRange: (a: number, b: number) => void;
  onTrim: (key: PieceKey, start: number, end: number) => void;
  /** 클립별 보정 미리보기 CSS 필터 (자동 색 보정일 때) */
  previewFilters: Record<string, string>;
  colorMode: "none" | "auto" | "lut";
  /** 색 스타일 비교 창 열기 */
  onCompareColor: () => void;
  /** 재생을 시작하거나 멈출 때 (음악 목록 미리듣기를 멈추게) */
  onPlayingChange?: (playing: boolean) => void;
}

type Trim = { i: number; edge: "start" | "end"; x0: number; delta: number };

/**
 * 하나의 타임라인 편집기: 넣은 파일들이 순서대로 조각으로 이어 붙고, 파일 경계를 넘어 이어서 재생된다.
 * 가위(B)로 나누고, 조각을 선택해 Delete로 지우면 앞뒤가 붙는다. 나뉜 조각은 합치기(컴파운드)로 다시 하나로.
 */
export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(props, ref) {
  const { clips, music, musicRepeat, missing, seek, onSplit, onDeletePieces, onMergePieces, onCutRange, onTrim } = props;
  // t는 재생 위치(초)로 쓰므로 번역 함수는 tl
  const { t: tl } = useTranslation("editor");
  const { blocks, total } = useMemo(() => timeline(clips), [clips]);
  const ruler = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  // 플레이어 여러 개: 보이는 것(active)은 하나, 나머지는 앞뒤 조각을 열어 그 시작/끝에 맞춰 둔 채 숨겨 둔다.
  // 경계를 넘으면 파일을 새로 열지 않고 준비된 플레이어로 바꿔 보여 준다.
  const vids = useRef<(HTMLVideoElement | null)[]>([]);
  const slots = useRef<Slot[]>(Array.from({ length: SLOTS }, () => ({ path: null, block: -1 })));
  /** 파일을 여는 중인 플레이어: 열리면 갈 위치 */
  const pending = useRef<(Pending | null)[]>(Array(SLOTS).fill(null));
  const active = useRef(0);
  /** 플레이어마다 마지막으로 가려던 위치 (다시 열었을 때 그 자리로) */
  const want = useRef<(Pending | null)[]>(Array(SLOTS).fill(null));
  /** 다시 열기 감시: 언제부터 기다렸는지, 몇 번 시도했는지 */
  const watch = useRef(Array.from({ length: SLOTS }, () => ({ since: 0, tries: 0 })));
  const [, rerender] = useState(0);
  /** 지금 보이는 플레이어 */
  const video = useMemo(() => ({ get current() { return vids.current[active.current] ?? null; } }), []);
  const bi = useRef(0);
  const [t, setT] = useState(0);
  const tRef = useRef(0);
  tRef.current = t;
  const [playing, setPlaying] = useState(false);
  const [markIn, setMarkIn] = useState<number | null>(null);
  const [markOut, setMarkOut] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [trim, setTrim] = useState<Trim | null>(null);
  const [preview, setPreview] = useState(() => localStorage.getItem("colorPreview") === "1");
  useEffect(() => localStorage.setItem("colorPreview", preview ? "1" : "0"), [preview]);
  const trimRef = useRef(trim);
  trimRef.current = trim;

  const pathOf = useCallback((id: string) => clips.find((c) => c.id === id)?.path ?? null, [clips]);
  const proxiesRef = useRef(props.proxies);
  proxiesRef.current = props.proxies;
  /** 원본을 열어 보니 WebKit이 재생하지 못한 파일 (확장자로 모르는 경우) */
  const broken = useRef(new Set<string>());
  /** 원본을 재생할 수 없는 파일인지 */
  const needsProxy = useCallback((p: string) => unplayable(p) || broken.current.has(p), []);
  /** 플레이어에 여는 주소: 원본을 재생할 수 없고 사본이 있으면 사본, 아니면 원본 */
  const srcOf = useCallback((p: string) => {
    const px = proxiesRef.current?.[p];
    return convertFileSrc(px && needsProxy(p) ? px : p);
  }, [needsProxy]);
  const missingNames = useMemo(
    () => [...new Set(blocks.map((b) => clips.find((c) => c.id === b.clipId)!).filter((c) => missing.has(c.path)).map((c) => c.name))],
    [blocks, clips, missing],
  );
  // 단위(파일 또는 컴파운드): 색과 컴파운드 표시용
  const unitInfo = useMemo(() => {
    const us = units(clips);
    const byClip = new Map<string, { index: number; compound: string | null; name: string }>();
    us.forEach((u, index) => {
      for (let i = u.first; i <= u.last; i++) byClip.set(clips[i].id, { index, compound: u.compound, name: unitName(clips, u) });
    });
    // 컴파운드가 차지하는 타임라인 범위
    const spans = us.filter((u) => u.compound).map((u) => {
      const ids = new Set(clips.slice(u.first, u.last + 1).map((c) => c.id));
      const bs = blocks.filter((b) => ids.has(b.clipId));
      return { key: u.compound!, name: unitName(clips, u), a: bs[0]?.offset ?? 0, b: bs.length ? bs[bs.length - 1].offset + bs[bs.length - 1].length : 0 };
    });
    return { byClip, spans };
  }, [clips, blocks]);
  const musicSeed = props.musicSeed;
  const musicLayout = useMemo(
    () => layoutMusic(music.map((m) => m.duration), total, musicRepeat, musicSeed, firstSong(music)),
    [music, total, musicRepeat, musicSeed],
  );

  // ───────── 미리보기 소리: 음악을 넣었으면 인코딩 결과처럼 음악을 함께 들려준다 ─────────
  // 원본 소리를 빼는 설정이면 원본은 끄고 음악만, 유지하면 둘을 섞는다(크기는 출력 설정 값). 음악이 없으면 원본 그대로.
  const keepOriginal = !!props.keepOriginal;
  const mix = props.audioMix;
  const levels = useMemo(() => {
    const placements = musicLayout.placements;
    const musicGain = placements.map((p) => (mix?.musicVolume ?? 1) * dbToGain(mix?.gainDb[music[p.index]?.path] ?? 0));
    const original = !placements.length ? 1 : keepOriginal ? (mix?.originalVolume ?? 1) : 0;
    return previewLevels(musicGain, original);
  }, [musicLayout, music, mix, keepOriginal]);
  const fades = useMemo(
    () => musicFades({ musicFadeInSec: props.musicFadeIn, musicFadeOutSec: props.musicFadeOut }, total),
    [props.musicFadeIn, props.musicFadeOut, total],
  );
  /** 음악 플레이어 2개: 지금 곡 + 다음 곡을 미리 열어 둔다. i = 맡은 배치, want = 열리면 갈 위치 */
  const auds = useRef<HTMLAudioElement[]>([]);
  const aSlots = useRef(Array.from({ length: 2 }, () => ({ i: -1, want: null as number | null })));
  const aud = useCallback((k: number) => {
    if (!auds.current[k]) {
      const a = new Audio();
      a.preload = "auto";
      a.addEventListener("loadedmetadata", () => {
        const w = aSlots.current[k].want;
        aSlots.current[k].want = null;
        if (w != null) a.currentTime = w;
      });
      auds.current[k] = a;
    }
    return auds.current[k];
  }, []);
  // 배치가 바뀌면(곡·순서·길이 편집) 맡은 배치를 지운다
  useEffect(() => {
    for (const sl of aSlots.current) sl.i = -1;
  }, [musicLayout]);
  useEffect(() => () => auds.current.forEach((a) => { a.pause(); a.removeAttribute("src"); a.load(); }), []);
  /** 타임라인 시각 t에 맞춰 음악을 재생(play) 또는 멈춘다. 재생 중에는 화면 갱신마다 부른다 */
  const syncMusic = useCallback((t: number, play: boolean) => {
    const pl = musicLayout.placements;
    const S = aSlots.current;
    const m = play ? musicAt(pl, t) : null;
    const load = (k: number, i: number, at: number) => {
      const a = aud(k);
      S[k] = { i, want: at };
      a.src = convertFileSrc(music[pl[i].index].path);
    };
    let k = m ? S.findIndex((x) => x.i === m.i) : -1;
    if (m && k < 0) {
      k = S.findIndex((x) => x.i !== m.i + 1); // 다음 곡을 열어 둔 플레이어는 남긴다
      if (k < 0) k = 0;
      load(k, m.i, m.at);
    }
    auds.current.forEach((a, j) => { if (j !== k && !a.paused) a.pause(); });
    if (!m) return;
    const a = aud(k);
    a.volume = Math.min(1, Math.max(0, (levels.music[m.i] ?? 1) * fadeAt(t, total, fades.fadeIn, fades.fadeOut)));
    if (a.readyState >= 1) {
      if (Math.abs(a.currentTime - m.at) > MUSIC_DRIFT) a.currentTime = m.at;
    } else S[k].want = m.at;
    if (a.paused) void a.play().catch(() => {});
    const n = m.i + 1;
    if (pl[n] && S[1 - k].i !== n) load(1 - k, n, 0);
  }, [musicLayout, music, aud, levels, fades, total]);
  const syncMusicRef = useRef(syncMusic);
  syncMusicRef.current = syncMusic;

  /** 플레이어마다 마지막 이동이 빠른 이동(근처 키프레임)이었는지: 그 뒤의 정확한 이동은 위치가 같아 보여도 한다 */
  const wasFast = useRef<boolean[]>(Array(SLOTS).fill(false));

  /**
   * 플레이어 k를 원본 위치로 (파일을 여는 중이면 열린 뒤 그 위치로).
   * fast: 끄는 동안 쓰는 빠른 이동(fastSeek). 정확한 프레임 대신 가까운 키프레임을 보여 준다
   * (WebKit 측정, 4K60 HEVC 키프레임 간격 1초: 정확한 이동 약 50ms, 빠른 이동 약 17ms). 멈추거나 놓으면 정확한 이동을 다시 한다.
   */
  const seekSlot = useCallback((k: number, source: number, play: boolean, fast = false) => {
    const v = vids.current[k];
    const path = slots.current[k].path;
    want.current[k] = { source, play: false };
    // 그 파일이 이미 열려 있으면 바로 이동, 아니면 열린 뒤(loadedmetadata) 이동
    if (!v || !path || v.getAttribute("src") !== srcOf(path) || v.readyState < 1) {
      pending.current[k] = { source, play, fast };
      return;
    }
    pending.current[k] = null;
    moveTo(v, source, fast, wasFast.current[k]);
    wasFast.current[k] = fast;
    if (play) void v.play();
  }, [srcOf]);

  /** 조각 i를 맡을 플레이어: 이미 맡은 것 → 같은 파일을 연 것 → 빈 것. keep의 조각을 맡은 플레이어는 되도록 남긴다 */
  const slotFor = useCallback((i: number, path: string, keep: number[]) => {
    const S = slots.current;
    const has = S.findIndex((x) => x.block === i);
    if (has >= 0) return has;
    const all = S.map((_, k) => k);
    const pool = all.filter((k) => !keep.includes(S[k].block));
    const cand = pool.length ? pool : all;
    const k = cand.find((x) => S[x].path === path) ?? cand.find((x) => S[x].block < 0) ?? cand[0];
    const fresh = S[k].path !== path;
    S[k] = { path, block: i };
    if (fresh) rerender((n) => n + 1); // 새 파일을 연다 (열리면 seekSlot이 정해 둔 위치로)
    return k;
  }, []);

  /** 그 파일의 한 프레임 길이 (60fps 원본이면 1/60초) */
  const frameOf = useCallback((id: string) => {
    const fps = clips.find((c) => c.id === id)?.fps;
    return fps && fps > 0 ? 1 / fps : FRAME;
  }, [clips]);

  /** 타임라인 위치 tt로. fast: 끄는 동안의 빠른 이동 (보이는 플레이어만) */
  const goTo = useCallback(
    (tt: number, play: boolean, fast = false) => {
      if (!blocks.length) return;
      const x = Math.min(Math.max(0, tt), total);
      const i = blockAt(blocks, x);
      const b = blocks[i];
      bi.current = i;
      tRef.current = x; // 다음 렌더 전에 이어지는 이동(휠, ⌥ 끌기)이 새 위치에서 시작하도록
      setT(x);
      const source = Math.min(b.end, b.start + (x - b.offset));
      const k = slotFor(i, pathOf(b.clipId)!, [i - 1, i + 1]);
      if (k !== active.current) {
        const old = vids.current[active.current];
        active.current = k; // 먼저 바꿔 두어야 이전 플레이어의 pause가 재생 상태를 끄지 않는다
        old?.pause();
        rerender((n) => n + 1);
      }
      seekSlot(k, source, play, fast);
      // 앞뒤 조각을 숨은 플레이어에 미리 열어 경계 위치에 맞춰 둔다
      for (const j of [i + 1, i - 1]) {
        const bj = blocks[j];
        if (!bj) continue;
        const kj = slotFor(j, pathOf(bj.clipId)!, [i, j === i + 1 ? i - 1 : i + 1]);
        if (kj === active.current) continue;
        seekSlot(kj, j > i ? bj.start : Math.max(bj.start, bj.end - frameOf(bj.clipId)), false);
      }
    },
    [blocks, total, pathOf, slotFor, seekSlot, frameOf],
  );

  // 화면을 그린 뒤: 파일이 이미 열려 있는데 이동이 남아 있으면 처리한다
  // (같은 파일로 되돌아가 src가 그대로면 loadedmetadata가 다시 오지 않으므로)
  useEffect(() => {
    slots.current.forEach((sl, k) => {
      const p = pending.current[k];
      const v = vids.current[k];
      if (!p || !v || !sl.path || v.readyState < 1 || v.getAttribute("src") !== srcOf(sl.path)) return;
      pending.current[k] = null;
      moveTo(v, p.source, !!p.fast, true);
      wasFast.current[k] = !!p.fast;
      if (p.play && k === active.current) void v.play();
    });
  });

  // 영상이 열리지 않고 멈춰 있으면 다시 연다. 하드웨어 인코딩이 돌고 있을 때(인코딩 중, 기기 측정 중) 영상을 열면
  // 열기에 실패하거나 첫 장면이 나오지 않은 채 검게 남는 일이 있다. 기다리는 시간은 3초부터 두 배씩(최대 30초).
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      slots.current.forEach((sl, k) => {
        const v = vids.current[k];
        const w = watch.current[k];
        if (!v || !sl.path) return;
        if (!v.error && v.readyState >= 2) return void (watch.current[k] = { since: 0, tries: 0 }); // 장면이 나와 있음
        if (!w.since) return void (w.since = now);
        // 이동(탐색) 중이면 조금 더 기다린다 (끄는 동안 잠깐 비는 것은 정상)
        if (now - w.since < Math.min(30000, (v.seeking && !v.error ? 6000 : 3000) * 2 ** w.tries)) return;
        w.since = now;
        w.tries++;
        pending.current[k] = null;
        v.load();
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // 편집으로 타임라인이 바뀌면 위치를 유지하며 다시 맞추고, 번호가 바뀐 선택은 해제
  useEffect(() => {
    // 조각 번호가 바뀌었으니 플레이어의 조각 배정만 지운다 (연 파일은 그대로 다시 쓴다)
    for (const sl of slots.current) sl.block = -1;
    goTo(Math.min(tRef.current, total), false);
    setMarkIn((m) => (m != null && m > total ? null : m));
    setMarkOut((m) => (m != null && m > total ? null : m));
    setPicked(new Set());
  }, [blocks, total, goTo]);

  useEffect(() => {
    if (seek) goTo(seek.time, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seek]);

  // 재생 중 매 프레임: 조각 끝에서 다음 조각으로 (지운 부분은 보이지 않게)
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const v = video.current;
      const b = blocks[bi.current];
      if (v && b && !pending.current[active.current]) {
        const s = v.currentTime;
        if (s >= b.end - 0.02) {
          const next = bi.current + 1;
          if (next < blocks.length) goTo(blocks[next].offset, true);
          else {
            v.pause();
            setT(total);
          }
        } else {
          const now = b.offset + Math.max(0, s - b.start);
          setT(now);
          syncMusicRef.current(now, true);
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, blocks, goTo, total]);

  const togglePlay = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (!v.paused) return v.pause();
    if (tRef.current >= total - 0.05) goTo(0, true);
    else void v.play();
    syncMusicRef.current(tRef.current, true); // 누른 순간에 음악도 시작 (자동 재생 제한을 피해 사용자 동작 안에서)
  }, [goTo, total]);

  // 멈추면 음악도 멈춘다
  useEffect(() => {
    if (!playing) syncMusicRef.current(tRef.current, false);
  }, [playing]);
  const onPlayingChange = props.onPlayingChange;
  useEffect(() => onPlayingChange?.(playing), [playing, onPlayingChange]);

  // 원본 소리: 음악만 쓰는 설정이면 끄고, 섞으면 출력 설정의 원본 크기로
  useEffect(() => {
    for (const v of vids.current) {
      if (!v) continue;
      v.muted = levels.original <= 0;
      if (levels.original > 0) v.volume = Math.min(1, levels.original);
    }
  });

  const pickedKeys = useCallback(() => [...picked].filter((i) => blocks[i]).map((i) => pieceKey(blocks[i])), [picked, blocks]);
  const range = markIn != null && markOut != null ? { a: Math.min(markIn, markOut), b: Math.max(markIn, markOut) } : null;

  const actions: EditorHandle = {
    togglePlay,
    pause: () => { if (video.current && !video.current.paused) video.current.pause(); },
    split: () => { video.current?.pause(); onSplit(tRef.current); },
    deleteSelected: () => {
      const keys = pickedKeys();
      if (!keys.length) {
        if (range && range.b - range.a >= 0.05) actions.cutRange(); // 조각 선택이 없으면 I/O 범위 잘라내기
        return;
      }
      video.current?.pause();
      const first = Math.min(...[...picked].map((i) => blocks[i]?.offset ?? Infinity));
      if (Number.isFinite(first)) { tRef.current = first; setT(first); }
      onDeletePieces(keys);
    },
    mergeSelected: () => onMergePieces(pickedKeys()),
    selectAll: () => setPicked(new Set(blocks.map((_, i) => i))),
    clearSelection: () => { setPicked(new Set()); setMarkIn(null); setMarkOut(null); setMenu(null); },
    markIn: () => setMarkIn(tRef.current),
    markOut: () => setMarkOut(tRef.current),
    cutRange: () => {
      if (!range || range.b - range.a < 0.05) return;
      video.current?.pause();
      onCutRange(range.a, range.b);
      setMarkIn(null);
      setMarkOut(null);
      tRef.current = range.a;
      setT(range.a);
    },
    // 재생 중이면 처음부터 이어서 재생, 끝으로 가면 멈춘다
    goStart: () => goTo(0, !!video.current && !video.current.paused),
    goEnd: () => { video.current?.pause(); goTo(total, false); },
    current: () => {
      const b = blocks[blockAt(blocks, tRef.current)];
      return b ? { clipId: b.clipId, source: Math.min(b.end, b.start + (tRef.current - b.offset)) } : null;
    },
    selectedClipIds: () => [...new Set([...picked].sort((a, b) => a - b).filter((i) => blocks[i]).map((i) => blocks[i].clipId))],
  };
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  useImperativeHandle(ref, () => ({
    togglePlay: () => actionsRef.current.togglePlay(),
    pause: () => actionsRef.current.pause(),
    split: () => actionsRef.current.split(),
    deleteSelected: () => actionsRef.current.deleteSelected(),
    mergeSelected: () => actionsRef.current.mergeSelected(),
    selectAll: () => actionsRef.current.selectAll(),
    clearSelection: () => actionsRef.current.clearSelection(),
    markIn: () => actionsRef.current.markIn(),
    markOut: () => actionsRef.current.markOut(),
    cutRange: () => actionsRef.current.cutRange(),
    goStart: () => actionsRef.current.goStart(),
    goEnd: () => actionsRef.current.goEnd(),
    current: () => actionsRef.current.current(),
    selectedClipIds: () => actionsRef.current.selectedClipIds(),
  }));

  // 단축키: e.code(물리 키) 기준 — 한글 입력 상태에서도 동작
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return;
      const a = actionsRef.current;
      if (e.metaKey && e.code === "KeyA") { e.preventDefault(); a.selectAll(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const b = blocks[blockAt(blocks, tRef.current)];
      const d = e.shiftKey ? 5 : b ? frameOf(b.clipId) : FRAME;
      switch (e.code) {
        case "Space": e.preventDefault(); a.togglePlay(); break;
        case "KeyB": a.split(); break;
        case "KeyI": a.markIn(); break;
        case "KeyO": a.markOut(); break;
        case "Escape": a.clearSelection(); break;
        case "Delete":
        case "Backspace": e.preventDefault(); a.deleteSelected(); break;
        case "Home": e.preventDefault(); a.goStart(); break;
        case "End": e.preventDefault(); a.goEnd(); break;
        case "ArrowLeft": e.preventDefault(); goTo(tRef.current - d, false); break;
        case "ArrowRight": e.preventDefault(); goTo(tRef.current + d, false); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, blocks, frameOf]);

  // 조각 양 끝 드래그(다듬기): 놓을 때 한 번 적용 (실행 취소 1단계)
  const trimming = trim !== null;
  useEffect(() => {
    if (!trimming) return;
    const move = (ev: MouseEvent) => {
      const r = track.current!.getBoundingClientRect();
      setTrim((s) => s && { ...s, delta: ((ev.clientX - s.x0) / r.width) * total });
    };
    const up = () => {
      const s = trimRef.current;
      setTrim(null);
      if (!s || Math.abs(s.delta) < 0.02) return;
      const b = blocks[s.i];
      if (!b) return;
      onTrim(pieceKey(b), s.edge === "start" ? b.start + s.delta : b.start, s.edge === "end" ? b.end + s.delta : b.end);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up, { once: true });
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [trimming, blocks, total, onTrim]);

  // 타임라인 끌기(스크럽): 누른 채 좌우로 움직이면 재생 위치가 따라간다. 화면 갱신마다 한 번만 이동.
  // 움직이는 동안은 빠른 이동(가까운 키프레임), 잠깐 멈추거나 놓으면 정확한 프레임으로.
  // 파일·자르기 경계, 처음·끝, 범위 표시(I/O)에 붙는다(⌘를 누르면 붙지 않음). ⌥를 누른 채 끌면 1/10 속도로 세밀하게.
  // 끄는 동안의 빠른 미리보기: 사본(core/proxy)을 원본 위에 겹쳐 보여 준다. 사본은 정확한 이동이 1~3ms라 끄는 대로 따라온다.
  // 놓으면(트랙패드는 잠깐 멈추면) 원본이 그 프레임을 보여 줄 때까지 기다렸다가 사본을 숨긴다. 재생과 멈춘 화면은 원본 화질.
  const quick = useRef<HTMLVideoElement>(null);
  const [quickOn, setQuickOn] = useState(false);
  const [quickClip, setQuickClip] = useState<string | null>(null);
  /** 끄는 중이라 사본 그림을 보여도 되는지 */
  const quickLive = useRef(false);
  /** 사본 파일을 여는 중이면 열린 뒤 갈 위치 */
  const quickWant = useRef<number | null>(null);
  /** 마우스로 끄는 중 (트랙패드 쓸기와 달리 놓을 때까지 사본을 둔다) */
  const dragging = useRef(false);
  const quickTo = useCallback((x: number) => {
    const q = quick.current;
    if (!q || !blocks.length) return;
    const b = blocks[blockAt(blocks, Math.min(Math.max(0, x), total))];
    const path = pathOf(b.clipId);
    const px = path ? proxiesRef.current?.[path] : null;
    // 사본이 없거나, 플레이어가 이미 사본을 연 파일(원본을 재생할 수 없는 파일)이면 겹치지 않는다
    if (!path || !px || needsProxy(path)) {
      quickLive.current = false;
      setQuickOn(false);
      return;
    }
    quickLive.current = true;
    setQuickClip(b.clipId);
    const source = Math.min(b.end, b.start + (x - b.offset));
    const url = convertFileSrc(px);
    if (q.getAttribute("src") !== url) {
      setQuickOn(false); // 다른 파일의 마지막 그림이 보이지 않게
      quickWant.current = source;
      q.src = url;
    } else if (q.readyState < 1) quickWant.current = source;
    else q.currentTime = source;
  }, [blocks, total, pathOf, needsProxy]);
  /** 끄기를 마쳤을 때: 원본이 그 프레임을 보여 주면 사본을 숨긴다 (늦어도 1.5초 뒤) */
  const quickSettle = useCallback(() => {
    quickLive.current = false;
    const since = performance.now();
    const check = () => {
      if (quickLive.current) return; // 다시 끄기 시작
      const v = video.current;
      if (!v || (!v.seeking && v.readyState >= 2) || performance.now() - since > 1500) setQuickOn(false);
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }, [video]);

  const scrubEl = useRef<HTMLElement | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const settle = useRef(0);
  /** 끄는 중 마지막으로 보낸 위치 */
  const glideFrom = useRef(0);
  /** 끄는 중의 이동: 크게 건너뛰면 빠른 이동, 잠깐 멈추면 정확한 프레임으로 다시 맞춘다 */
  const glide = useCallback((x: number) => {
    goTo(x, false, Math.abs(x - glideFrom.current) > FAST_OVER);
    quickTo(x);
    glideFrom.current = x;
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      goTo(x, false);
      if (!dragging.current) quickSettle();
    }, SETTLE_MS);
  }, [goTo, quickTo, quickSettle]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const snapPoints = useMemo(() => [0, total, ...boundaries(blocks).map((b) => b.at)], [blocks, total]);
  /** x(초)를 가까운 경계에 붙인다. px당 시간은 끄는 요소의 폭으로 */
  const snap = useCallback((x: number, width: number) => {
    const tol = (SNAP_PX / Math.max(1, width)) * total;
    let best = x;
    let dist = tol;
    for (const p of [...snapPoints, ...(markIn != null ? [markIn] : []), ...(markOut != null ? [markOut] : [])]) {
      if (Math.abs(p - x) < dist) { dist = Math.abs(p - x); best = p; }
    }
    return best;
  }, [snapPoints, markIn, markOut, total]);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const startScrub = (e: React.MouseEvent, el: HTMLElement) => {
    if (e.button !== 0) return;
    e.preventDefault(); // 끄는 동안 글자 선택 방지
    video.current?.pause();
    scrubEl.current = el;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * total;
    goTo(e.metaKey ? x : snap(x, r.width), false);
    glideFrom.current = tRef.current;
    dragging.current = true;
    quickTo(tRef.current);
    setScrubbing(true);
  };
  useEffect(() => {
    if (!scrubbing) return;
    let raf = 0;
    let last: MouseEvent | null = null;
    /** ⌥로 세밀하게 끌 때의 기준 (누른 순간의 마우스 x와 재생 위치) */
    let fine: { x: number; t: number } | null = null;
    const at = (ev: MouseEvent) => {
      const r = scrubEl.current!.getBoundingClientRect();
      if (ev.altKey) {
        fine ??= { x: ev.clientX, t: tRef.current };
        return fine.t + ((ev.clientX - fine.x) / r.width) * total * 0.1;
      }
      fine = null;
      const x = ((ev.clientX - r.left) / r.width) * total;
      return ev.metaKey ? x : snapRef.current(x, r.width);
    };
    const move = (ev: MouseEvent) => {
      last = ev;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (last) glide(at(last)); });
    };
    const up = (ev: MouseEvent) => {
      cancelAnimationFrame(raf);
      clearTimeout(settle.current);
      goTo(at(ev), false);
      dragging.current = false;
      quickSettle();
      setScrubbing(false);
      // 놓으면 미리보기 그림을 닫는다 (마우스를 다시 움직이면 그 자리 그림이 다시 뜬다). 놓은 뒤 바로 창 밖으로 나가면
      // WebKit이 mouseleave를 보내지 않아 그림이 남기 때문 (앱에서 확인)
      setHover(null);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up, { once: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [scrubbing, goTo, glide, total, quickSettle]);

  // 트랙패드 좌우 쓸기(또는 Shift+휠): 재생 위치를 조금씩 옮긴다. 손가락 이동 1px = 타임라인 1px (⌥: 1/10)
  const tlEl = useRef<HTMLDivElement>(null);
  const hasTimeline = blocks.length > 0 && missingNames.length === 0; // 타임라인이 화면에 있을 때 붙인다
  const nudge = useRef({ glide, total });
  nudge.current = { glide, total };
  useEffect(() => {
    const el = tlEl.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      const dx = ev.deltaX || (ev.shiftKey ? ev.deltaY : 0);
      if (!dx || (!ev.shiftKey && Math.abs(dx) < Math.abs(ev.deltaY))) return; // 세로 스크롤은 그대로
      ev.preventDefault();
      const w = track.current?.getBoundingClientRect().width ?? el.getBoundingClientRect().width;
      const { glide: g, total: tot } = nudge.current;
      video.current?.pause();
      if (Math.abs(tRef.current - glideFrom.current) > FAST_OVER) glideFrom.current = tRef.current; // 다른 곳으로 옮긴 뒤 처음 쓸기
      g(Math.min(tot, Math.max(0, tRef.current + (dx / Math.max(1, w)) * tot * (ev.altKey ? 0.1 : 1))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [hasTimeline]);

  // ───────── 필름스트립·마우스 미리보기: 파일마다 2초 간격 키프레임 그림 (core/thumbs) ─────────
  const [trackBox, setTrackBox] = useState({ w: 0, h: 0, left: 0 });
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const read = () => setTrackBox({ w: el.clientWidth, h: el.clientHeight, left: el.offsetLeft });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasTimeline]);
  /** 그림 한 칸의 너비(px): 조각 높이(위아래 3px 빼고 위쪽 색 띠 3px 빼고)에 16:9 */
  const tileW = Math.max(24, Math.round(((trackBox.h || 44) - 9) * 16 / 9));
  /** 파일 clipId의 원본 시각 source에 가장 가까운 그림 (없으면 null) */
  const thumbAt = useCallback((clipId: string, source: number) => {
    const p = pathOf(clipId);
    const set = p ? props.thumbs?.[p] : null;
    if (!set) return null;
    const i = pickThumb(set, source);
    return i < 0 ? null : convertFileSrc(thumbPath(set, i));
  }, [pathOf, props.thumbs]);
  /** 마우스를 올린 곳 (트랙 왼쪽 끝부터 px, 타임라인 시각) */
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const onHover = (e: React.MouseEvent) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const x = Math.min(r.width, Math.max(0, e.clientX - r.left));
    setHover({ x, t: (x / r.width) * total });
  };
  // 포인터가 페이지를 떠나거나 창이 포커스를 잃으면 미리보기 그림을 지운다
  useEffect(() => {
    const clear = () => setHover(null);
    const out = (e: MouseEvent) => { if (!e.relatedTarget) clear(); };
    document.addEventListener("mouseout", out);
    window.addEventListener("blur", clear);
    return () => {
      document.removeEventListener("mouseout", out);
      window.removeEventListener("blur", clear);
    };
  }, []);
  /** 미리보기 그림: 끄는 중에는 재생 위치(영상이 따라오기 전에 바로 보이게), 아니면 마우스 위치 */
  const peek = scrubbing ? { x: (t / Math.max(total, 1e-9)) * trackBox.w, t } : hover;
  const peekImg = useMemo(() => {
    if (!peek || !blocks.length) return null;
    const b = blocks[Math.max(0, blockAt(blocks, peek.t))];
    return thumbAt(b.clipId, b.start + Math.max(0, Math.min(b.length, peek.t - b.offset)));
  }, [peek?.t, blocks, thumbAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // 우클릭 메뉴: 창 아래·오른쪽 끝에 걸리면 위·왼쪽으로 펼친다
  const menuEl = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!menu || !menuEl.current) return setMenuPos(null);
    const { width, height } = menuEl.current.getBoundingClientRect();
    const pad = 6;
    const left = menu.x + width + pad > window.innerWidth ? Math.max(pad, menu.x - width) : menu.x;
    const top = menu.y + height + pad > window.innerHeight ? Math.max(pad, menu.y - height) : menu.y;
    setMenuPos({ left, top });
  }, [menu]);

  // 우클릭 메뉴는 다른 곳을 누르면 닫힌다
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  if (!blocks.length)
    return (
      <div className="player placeholder dim">
        {tl("editor.emptyLine1")}
        <br />
        {tl("editor.emptyLine2")}
      </div>
    );
  if (missingNames.length)
    return (
      <div className="player placeholder">
        {tl("editor.missingLine1", { names: missingNames.join(", ") })}
        <br />
        {tl("editor.missingLine2")}
      </div>
    );

  const pct = (x: number) => `${(x / total) * 100}%`;
  const cur = blocks[Math.max(0, blockAt(blocks, t))];
  const curClip = clips.find((c) => c.id === cur.clipId)!;
  const sel = range ?? (markIn != null ? { a: Math.min(markIn, t), b: Math.max(markIn, t), preview: true } : null);
  const nPicked = [...picked].filter((i) => blocks[i]).length;
  const curUnit = unitInfo.byClip.get(cur.clipId);

  const pickPiece = (e: React.MouseEvent, i: number) => {
    setPicked((p) => {
      if (e.shiftKey || e.metaKey) {
        const n = new Set(p);
        if (n.has(i)) n.delete(i);
        else n.add(i);
        return n;
      }
      return e.button === 2 && p.has(i) ? p : new Set([i]); // 우클릭은 이미 선택된 묶음을 유지
    });
  };

  const menuItem = (label: string, hint: string, fn: () => void, disabled = false) => (
    <button
      role="menuitem"
      disabled={disabled}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={() => { setMenu(null); fn(); }}
    >
      <span>{label}</span>
      <span className="dim">{hint}</span>
    </button>
  );

  // 원본을 재생할 수 없는 파일: 사본이 생길 때까지 진행을 보여 준다
  const activePath = slots.current[active.current]?.path ?? null;
  let proxyNote: string | null = null;
  if (activePath && needsProxy(activePath) && !props.proxies?.[activePath]) {
    const pr = props.proxyProgress?.[activePath];
    const pct = Math.round((pr?.ratio ?? 0) * 100);
    if (pr?.paused) proxyNote = tl("editor.proxyPaused", { pct });
    else if (!pr && props.proxies && activePath in props.proxies) proxyNote = tl("editor.proxyNone");
    else proxyNote = tl("editor.proxyMaking", { pct });
  }

  return (
    <div className="player">
      <div className="vstack" onClick={togglePlay}>
        {slots.current.map((sl, k) => {
          const clipId = sl.block >= 0 ? blocks[sl.block]?.clipId : undefined;
          const f = preview && clipId ? props.previewFilters[clipId] : undefined;
          return (
            <video
              key={k}
              ref={(el) => { vids.current[k] = el; }}
              className={k === active.current ? "on" : ""}
              style={f ? { filter: f } : undefined}
              src={sl.path ? srcOf(sl.path) : undefined}
              onError={(e) => {
                // 원본을 WebKit이 재생하지 못하면 그 파일은 사본으로 (사본이 생기면 바로 바꿔 연다)
                const err = e.currentTarget.error;
                if (!sl.path || err?.code !== MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED || broken.current.has(sl.path)) return;
                if (e.currentTarget.getAttribute("src") !== convertFileSrc(sl.path)) return;
                broken.current.add(sl.path);
                rerender((n) => n + 1);
              }}
              onLoadedMetadata={(e) => {
                const p = pending.current[k] ?? want.current[k]; // 다시 연 경우엔 마지막으로 가려던 위치로
                pending.current[k] = null;
                watch.current[k].since = Date.now(); // 장면이 나올 때까지 계속 지켜본다
                if (!p) return;
                moveTo(e.currentTarget, p.source, !!p.fast, true);
                wasFast.current[k] = !!p.fast;
                if (p.play && k === active.current) void e.currentTarget.play();
              }}
              onPlay={() => {
                if (k !== active.current) return;
                setPlaying(true);
                quickLive.current = false;
                setQuickOn(false);
              }}
              onPause={() => k === active.current && setPlaying(false)}
              preload="auto"
            />
          );
        })}
        <video
          ref={quick}
          className={`quick ${quickOn ? "on" : ""}`}
          style={preview && quickClip && props.previewFilters[quickClip] ? { filter: props.previewFilters[quickClip] } : undefined}
          muted
          preload="auto"
          onLoadedMetadata={(e) => {
            const w = quickWant.current;
            quickWant.current = null;
            if (w != null) e.currentTarget.currentTime = w;
          }}
          onSeeked={() => quickLive.current && setQuickOn(true)}
        />
        {proxyNote && <div className="vnote">{proxyNote}</div>}
      </div>
      <div className="controls">
        <span className="transport" role="group" aria-label={tl("editor.transport")}>
          <button className="icon" onClick={actions.goStart} title={tl("editor.goStartTip")} aria-label={tl("editor.goStart")}>
            <svg viewBox="0 0 16 16" aria-hidden><rect x="2.5" y="3" width="2" height="10" rx="0.6" /><path d="M13 3.6v8.8a.6.6 0 0 1-.92.5L5.6 8.5a.6.6 0 0 1 0-1l6.48-4.4a.6.6 0 0 1 .92.5z" /></svg>
          </button>
          <button className="icon play" onClick={togglePlay} title={tl("editor.playTip")} aria-label={playing ? tl("editor.pause") : tl("editor.play")}>
            {playing ? (
              <svg viewBox="0 0 16 16" aria-hidden><rect x="3.5" y="2.5" width="3" height="11" rx="0.8" /><rect x="9.5" y="2.5" width="3" height="11" rx="0.8" /></svg>
            ) : (
              <svg viewBox="0 0 16 16" aria-hidden><path d="M4.5 2.9v10.2a.7.7 0 0 0 1.06.6l8.1-5.1a.7.7 0 0 0 0-1.2l-8.1-5.1a.7.7 0 0 0-1.06.6z" /></svg>
            )}
          </button>
          <button className="icon" onClick={actions.goEnd} title={tl("editor.goEndTip")} aria-label={tl("editor.goEnd")}>
            <svg viewBox="0 0 16 16" aria-hidden><rect x="11.5" y="3" width="2" height="10" rx="0.6" /><path d="M3 3.6v8.8a.6.6 0 0 0 .92.5l6.48-4.4a.6.6 0 0 0 0-1L3.92 3.1a.6.6 0 0 0-.92.5z" /></svg>
          </button>
        </span>
        <span className="mono timepos">
          <TimeField
            className="mono time"
            value={t}
            onSeek={(x) => goTo(x, false)}
            aria-label={tl("editor.playheadTime")}
            title={tl("editor.playheadTimeTip")}
            disabled={!blocks.length}
          />
          {" / "}{formatTime(total)}
        </span>
        <button onClick={actions.split} title={tl("editor.splitTip")}>✂ {tl("editor.split")}</button>
        <button className={nPicked ? "danger" : ""} onClick={actions.deleteSelected} disabled={!nPicked && !range} title={tl("editor.deleteTip")}>
          {nPicked > 1 ? tl("editor.deletePieces", { count: nPicked }) : tl("editor.deletePiece")}
        </button>
        <button onClick={actions.mergeSelected} disabled={!nPicked} title={tl("editor.makeCompoundTip")}>{tl("editor.makeCompound")}</button>
        <button onClick={props.onMergeAll} disabled={!props.canMergeAll} title={tl("editor.compoundAllTip")}>{tl("editor.compoundAll")}</button>
        {props.colorMode === "auto" && (
          <label className="small check inline" title={tl("editor.previewTip")}>
            <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
            {tl("editor.preview")}
          </label>
        )}
        {props.colorMode === "auto" && (
          <button onClick={() => { video.current?.pause(); props.onCompareColor(); }} title={tl("editor.compareTip")}>{tl("editor.compare")}</button>
        )}
        <span className="hint">
          {curUnit?.compound ? `${curUnit.name} · ${curClip.name}` : curClip.name} · {tl("editor.source", { time: formatTime(Math.min(cur.end, cur.start + (t - cur.offset))) })}
          {range ? ` · ${tl("editor.range", { a: formatTime(range.a), b: formatTime(range.b) })}` : markIn != null ? ` · ${tl("editor.markIn", { time: formatTime(markIn) })}` : ""}
        </span>
      </div>
      <div className={`tl ${scrubbing ? "scrubbing" : ""}`} ref={tlEl} onMouseLeave={() => setHover(null)}>
        {peek && trackBox.w > 0 && (
          <div
            className={`tl-peek ${peekImg ? "" : "bare"}`}
            style={{ left: trackBox.left + Math.min(trackBox.w - 82, Math.max(82, peek.x)) }}
            aria-hidden
          >
            {peekImg && <img src={peekImg} alt="" draggable={false} />}
            <span>{formatTime(peek.t)}</span>
          </div>
        )}
        {/* 트랙 이름은 각 트랙의 접근성 이름에 있으므로 글은 숨긴다 */}
        <div className="tl-label dim small" aria-hidden>{tl("editor.trackTime")}</div>
        <div
          className="scrub compound"
          ref={ruler}
          onMouseDown={(e) => startScrub(e, e.currentTarget)}
          onMouseMove={onHover}
          title={tl("editor.scrubTip")}
          // 접근성: 재생 위치 슬라이더 (←/→ 한 프레임, ⇧ 5초 — 아래 단축키 처리)
          role="slider"
          tabIndex={blocks.length ? 0 : -1}
          aria-label={tl("editor.playhead")}
          aria-valuemin={0}
          aria-valuemax={Math.round(total * 100) / 100}
          aria-valuenow={Math.round(t * 100) / 100}
          aria-valuetext={`${formatTime(t)} / ${formatTime(total)}`}
        >
          {boundaries(blocks).map((x, i) => <div key={i} className={`cbound ${x.kind}`} style={{ left: pct(x.at) }} />)}
          {sel && <div className={`csel ${"preview" in sel ? "preview" : ""}`} style={{ left: pct(sel.a), width: pct(sel.b - sel.a) }} />}
          <div className="scrub-head" style={{ left: pct(t) }} />
        </div>
        <div className="tl-label dim small" aria-hidden>{tl("editor.trackVideo")}</div>
        <div
          className="ctrack"
          ref={track}
          role="group"
          aria-label={tl("editor.videoTrack")}
          onMouseMove={onHover}
          onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
        >
          {unitInfo.spans.map((sp) => (
            <div key={sp.key} className="ccomp" style={{ left: pct(sp.a), width: pct(sp.b - sp.a) }} aria-hidden />
          ))}
          {blocks.map((b, i) => {
            const c = clips.find((x) => x.id === b.clipId)!;
            const ui = unitInfo.byClip.get(b.clipId);
            const tr = trim && trim.i === i ? trim : null;
            const left = b.offset + (tr?.edge === "start" ? tr.delta : 0);
            const width = b.length + (tr ? (tr.edge === "start" ? -tr.delta : tr.delta) : 0);
            const set = props.thumbs?.[c.path];
            // 아직 그림이 없는 칸은 빼서 그 자리는 클립 색 막대 그대로 (만드는 중에 어두운 빈칸이 되지 않게)
            const tiles = (set && total > 0 ? stripTiles(b.start + (tr?.edge === "start" ? tr.delta : 0), Math.max(0.01, width), (Math.max(0.01, width) / total) * trackBox.w, tileW) : [])
              .map((tile) => ({ ...tile, src: thumbAt(c.id, tile.source) }))
              .filter((tile): tile is { x: number; source: number; src: string } => !!tile.src);
            return (
              <div
                key={i}
                role="button"
                aria-label={tl("editor.pieceAria", { n: i + 1, name: c.name, start: formatTime(b.start), end: formatTime(b.end) })}
                aria-pressed={picked.has(i)}
                className={`cpiece ${ui?.compound ? "in-comp" : ""} ${picked.has(i) ? "picked" : ""} ${tr ? "trimming" : ""} ${tiles.length ? "has-thumbs" : ""}`}
                style={{ left: pct(left), width: pct(Math.max(0.01, width)), background: color(ui?.index ?? 0) }}
                title={`${ui?.compound ? `${ui.name} · ` : ""}${c.name}  ${formatTime(b.start)} → ${formatTime(b.end)}\n${tl("editor.pieceHelp")}`}
                onMouseDown={(e) => {
                  pickPiece(e, i);
                  startScrub(e, track.current!);
                }}
              >
                {tiles.length > 0 && (
                  <div className="cthumbs" aria-hidden>
                    {tiles.map((tile) => (
                      <img key={tile.x} src={tile.src} alt="" draggable={false} decoding="async" style={{ left: tile.x, width: tileW }} />
                    ))}
                  </div>
                )}
                <div className="h h-start" onMouseDown={(e) => { e.stopPropagation(); setPicked(new Set([i])); setTrim({ i, edge: "start", x0: e.clientX, delta: 0 }); }} />
                <span>{ui?.compound ? <>▣ {ui.name} <span className="dim">{c.name}</span></> : <>{c.name} <span className="dim">{formatTime(b.start)}</span></>}</span>
                <div className="h h-end" onMouseDown={(e) => { e.stopPropagation(); setPicked(new Set([i])); setTrim({ i, edge: "end", x0: e.clientX, delta: 0 }); }} />
              </div>
            );
          })}
          <div className="scrub-head" style={{ left: pct(t) }} />
        </div>
        <div className="tl-label dim small" title={props.keepOriginal ? tl("editor.keepOriginalTip") : undefined} aria-hidden>{tl("editor.trackMusic")}</div>
        {/* 곡 배치·페이드·남는 구간은 그림으로만 (같은 정보가 음악 목록에 있다): 접근성 트리에는 트랙 하나만 */}
        <div className="mtrack" role="img" aria-label={tl("editor.musicTrack")} onMouseDown={(e) => startScrub(e, e.currentTarget)} onMouseMove={onHover}>
          {music.length === 0 && <span className="empty small">{props.keepOriginal ? tl("editor.noMusicKeep") : tl("editor.noMusicSilent")}</span>}
          {musicLayout.placements.map((p, i) => (
            <div
              key={i}
              className={`mpiece ${p.round > 0 ? "repeat" : ""} ${p.cut ? "cut" : ""}`}
              style={{ left: pct(p.offset), width: pct(p.length) }}
              title={`${music[p.index].name}${p.round > 0 ? ` (${tl("editor.repeatRound", { n: p.round + 1 })})` : ""}${p.cut ? ` — ${tl("editor.cutAtEnd")}` : ""}`}
            >
              {props.peaks?.[music[p.index].path] && (
                <Wave peaks={props.peaks[music[p.index].path]} dur={music[p.index].duration} from={0} len={p.length} />
              )}
              <span>{p.round > 0 ? "↻ " : ""}{music[p.index].name}</span>
            </div>
          ))}
          {music.length > 0 && (() => {
            const { fadeIn, fadeOut } = musicFades({ musicFadeInSec: props.musicFadeIn, musicFadeOutSec: props.musicFadeOut }, total);
            return (
              <>
                {fadeIn > 0 && <div className="mfade in" style={{ left: 0, width: pct(fadeIn) }} title={tl("editor.fadeIn", { sec: fadeIn.toFixed(1) })} />}
                {fadeOut > 0 && <div className="mfade out" style={{ left: pct(total - fadeOut), width: pct(fadeOut) }} title={tl("editor.fadeOut", { sec: fadeOut.toFixed(1) })} />}
              </>
            );
          })()}
          {musicLayout.silence > 0.05 && music.length > 0 && (
            <div className="msilence" style={{ left: pct(total - musicLayout.silence), width: pct(musicLayout.silence) }}><span>{tl("editor.silence")}</span></div>
          )}
          <div className="scrub-head" style={{ left: pct(t) }} />
        </div>
      </div>
      {trim && <div className="small accent">{tl("editor.trimming", { delta: `${trim.delta >= 0 ? "+" : ""}${trim.delta.toFixed(2)}` })}</div>}
      {menu && (
        <div
          ref={menuEl}
          className="ctxmenu"
          role="menu"
          style={{ left: menuPos?.left ?? menu.x, top: menuPos?.top ?? menu.y, visibility: menuPos ? undefined : "hidden" }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {menuItem(tl("editor.menu.split"), "B", actions.split)}
          {menuItem(nPicked > 1 ? tl("editor.menu.deletePieces", { count: nPicked }) : tl("editor.menu.deletePiece"), "Delete", actions.deleteSelected, !nPicked)}
          <hr />
          {menuItem(tl("editor.menu.makeCompound"), "", actions.mergeSelected, !nPicked)}
          {menuItem(tl("editor.compoundAll"), "", props.onMergeAll, !props.canMergeAll)}
          <hr />
          {menuItem(tl("editor.menu.selectAll"), "⌘A", actions.selectAll)}
          {menuItem(tl("editor.menu.clearSelection"), "Esc", actions.clearSelection, !nPicked)}
          {props.colorMode !== "none" && (
            <>
              <hr />
              {menuItem(nPicked ? tl("editor.menu.styleForSelection") : tl("editor.compare"), "", props.onCompareColor)}
            </>
          )}
        </div>
      )}
    </div>
  );
});
