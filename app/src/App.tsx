import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { ask, message, open, save } from "@tauri-apps/plugin-dialog";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { fileNameFromRule, uniquePath } from "./core/naming";
import { listen } from "@tauri-apps/api/event";
import * as E from "./core/editor";
import { buildCommand, normalizeGainDb } from "./core/buildCommand";
import { QueueRunner } from "./core/runner";
import { tauriBackend } from "./core/tauriBackend";
import { recommend, type SystemInfo } from "./core/recommend";
import { deletePreset, parsePresets, savePreset, type Preset } from "./core/presets";
import * as H from "./core/history";
import * as M from "./core/mcp";
import { completeProject, isProjectPath, makeDoc, parseProject, parseProjectDraft, PROJECT_EXT, PROJECT_EXTS, projectNameFromPath, referencedPaths, serializeProject, withProjectExt, type ProjectDoc } from "./core/projectDoc";
import { ProjectBar } from "./components/ProjectBar";
import { EnqueueBar } from "./components/EnqueueBar";
import { ErrorBanner } from "./components/ErrorBanner";
import { ColorCompare } from "./components/ColorCompare";
import { COLOR_STYLES, colorParams, cssPreview, describe as describeColor, resolveStyle, styleFilter, summarize, unitStats, type ColorStats } from "./core/color";
import type { Queue } from "./core/queue";
import { ClipList } from "./components/ClipList";
import { MusicPanel } from "./components/MusicPanel";
import { OutputPanel } from "./components/OutputPanel";
import { Editor, type EditorHandle } from "./components/Editor";
import { blockAt, canCompoundAll, deletePieces, effectiveMode, locate, makeCompound, moveUnit, normalizeEntries, removeRange, removeUnit, pieceKey, splitAt, trimPiece, unitName, unitOf, units, type PieceKey } from "./core/compound";
import { QueuePanel } from "./components/QueuePanel";
import { firstSong, jobSeed, playOrder, reshuffleSeed } from "./core/musicLayout";
import { SelfCheck } from "./components/SelfCheck";
import { SpeedPlanDialog } from "./components/SpeedPlan";
import { UpdateDialog, UpdateNotice } from "./components/UpdateDialog";
import { CrashNotice, type CrashInfo } from "./components/CrashNotice";
import { useUpdater } from "./components/useUpdater";
import { RELEASES_URL } from "./core/update";
import { openUrl } from "@tauri-apps/plugin-opener";
import * as EP from "./core/enqueueProgress";
import { applyOption, cacheKey, dirOf, freshEntries, learn, makePlan, measure, mergeProbe, needsReprobe, PROBE_LEN, PROBE_WARMUP, speedSource, type Measure, type Plan, type SpeedBook, type SpeedOption, type SpeedSet } from "./core/speedPlan";
import { describeProfile, modelSpeeds, profileValid, runDeviceBench, suggestedSplit, type DeviceProfile } from "./core/deviceProfile";
import { canSplit, decodeProbeArgs, fpsOf, probeAt } from "./core/parallel";
import { learnedSpeed, projectDuration } from "./core/eta";
import { needsQuick, THUMB_STEP, usedRanges, withProgress, type ThumbSet } from "./core/thumbs";
import { nextProxy, type ProxyProgress } from "./core/proxy";
import type { Project } from "./core/project";
import { capsFromInfo, capsOf, checkRows, modeProblem, withCheck, worstLevel, type CheckReport } from "./core/selfCheck";
import { isProtectedPath } from "./core/permissions";
import { useTranslation } from "react-i18next";
import { i18n, SUPPORTED } from "./i18n";
import "./styles.css";

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|avi|mts|m2ts)$/i;
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|flac|ogg|aif|aiff)$/i;

interface MediaInfo {
  duration: number;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  fps_expr?: string | null;
  has_audio: boolean;
  color_range?: string | null;
  sar?: string | null;
  rotation?: number | null;
}

/** ffprobe 결과 → 클립 정보 (모르는 값은 넣지 않는다) */
const clipInfo = (path: string, i: MediaInfo): E.ClipInfo => ({
  path,
  duration: i.duration,
  ...(i.fps != null ? { fps: i.fps } : {}),
  ...(i.fps_expr ? { fpsExpr: i.fps_expr } : {}),
  hasAudio: i.has_audio,
  ...E.sourceFormat({
    width: i.width ?? undefined,
    height: i.height ?? undefined,
    colorRange: i.color_range === "tv" || i.color_range === "pc" ? i.color_range : undefined,
    sar: i.sar ?? undefined,
    rotation: i.rotation ?? undefined,
  }),
});

/** 실행 취소 대상: 편집 내용(클립·구간·음악). 출력 설정은 대상이 아니다. */
type EditDoc = { clips: E.Clips; music: E.MusicItem[] };
/**
 * 제목 없는 프로젝트의 이름. 화면 언어와 상관없이 이 값을 그대로 저장한다 (예전 프로젝트·자동 보관과 같은 값).
 * 화면에는 번역한 "제목 없음"을 보여 준다.
 */
const UNTITLED = "제목 없음";
/** 제목 없는 프로젝트인지: 비었거나, 저장값이거나, 어떤 언어로든 "제목 없음" 번역과 같으면 */
const isUntitled = (name: string) =>
  !name.trim() || name === UNTITLED || SUPPORTED.some((l) => i18n.getFixedT(l, "app")("untitled") === name);
const RECENT_MAX = 8;

const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** 큐에 넣을 때 고른 방식 (취소하면 null) */
type SpeedChoice = { option: SpeedOption | null; speed?: number; key?: string; note: string; plan?: Plan; why?: string } | null;

/** 큐에 넣은 결과. none: 시작하기 전에 그만둠 / failed: 오류 */
type EnqueueResult = "done" | "cancelled" | "none" | "failed";
/** 에이전트(MCP)가 큐에 넣을 때: 창 없이, 실패 이유를 여기에 받는다 */
type AgentRun = { error?: string };

export default function App() {
  const { t } = useTranslation("app");
  const runner = useMemo(() => new QueueRunner(tauriBackend), []);
  const [queue, setQueue] = useState<Queue>([]);
  // 편집 상태와 실행 취소 이력
  const [hist, setHist] = useState(() => H.initHistory<EditDoc>({ clips: [], music: load("music", []) }));
  const { clips, music } = hist.present;
  const editDoc = useCallback((f: (d: EditDoc) => EditDoc) => {
    setHist((h) => {
      const n = f(h.present);
      return n === h.present ? h : H.push(h, n);
    });
  }, []);
  const setClips = useCallback(
    // 편집 뒤 같은 파일의 이웃 항목(컴파운드 경계로 나뉘었던 것)을 정리
    (f: (c: E.Clips) => E.Clips) => editDoc((d) => { const c = normalizeEntries(f(d.clips)); return c === d.clips ? d : { ...d, clips: c }; }),
    [editDoc],
  );
  const setMusic = useCallback(
    (f: E.MusicItem[] | ((m: E.MusicItem[]) => E.MusicItem[])) =>
      editDoc((d) => { const m = typeof f === "function" ? f(d.music) : f; return m === d.music ? d : { ...d, music: m }; }),
    [editDoc],
  );
  // 프로젝트 정보: 이름, 파일 경로, 마지막으로 파일에 저장(또는 열었던) 내용
  const [projectName, setProjectName] = useState(UNTITLED);
  /** 결과 방식: 하나로 합치기 / 클립마다 따로 (프로젝트 파일에 함께 저장) */
  const [outputMode, setOutputMode] = useState<E.OutputMode>("join");
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [autosaved, setAutosaved] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => load("recentProjects", []));
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const restored = useRef(false);
  // 색 분석 결과: 파일 경로별로 기억 (실행 취소 대상 아님, 프로젝트 파일에는 함께 저장)
  const [colorCache, setColorCache] = useState<Record<string, ColorStats>>(() => load("colorCache", {}));
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const colorFailed = useRef(new Set<string>());
  // 색 스타일 비교 창: 지금 보고 있는 파일과 시각
  const [compare, setCompare] = useState<{ clipId: string; source: number; selection: string[] } | null>(null);
  useEffect(() => {
    const keys = Object.keys(colorCache);
    const trimmed = keys.length > 500 ? Object.fromEntries(keys.slice(-500).map((k) => [k, colorCache[k]])) : colorCache;
    localStorage.setItem("colorCache", JSON.stringify(trimmed));
  }, [colorCache]);
  /** 편집 상태의 클립에 색 분석 결과를 붙인다 (인코딩·저장용) */
  // 원본에 소리가 있는지: 예전에 넣은 파일은 기록이 없어 백그라운드로 확인해 둔다 (경로별, 실행 취소 대상 아님)
  const [audioInfo, setAudioInfo] = useState<Record<string, boolean>>(() => load("audioInfo", {}));
  useEffect(() => localStorage.setItem("audioInfo", JSON.stringify(audioInfo)), [audioInfo]);
  const withColor = useCallback(
    // 캐시가 더 최신일 수 있다 (하늘 정도를 새로 잰 결과 등) → 캐시 우선. 소리 유무도 여기서 붙인다
    (cs: E.Clips): E.Clips =>
      cs.map((c) => {
        let x = colorCache[c.path] && colorCache[c.path] !== c.colorStats ? { ...c, colorStats: colorCache[c.path] } : c;
        if (x.hasAudio === undefined && audioInfo[c.path] !== undefined) x = { ...x, hasAudio: audioInfo[c.path] };
        return x;
      }),
    [colorCache, audioInfo],
  );
  // 음악 파형: 곡마다 한 번 뽑아 저장해 둔다 (137분 곡도 몇 초)
  const [peaks, setPeaks] = useState<Record<string, Uint8Array>>({});
  const peaksBusy = useRef(false);
  const [thumbs, setThumbs] = useState<Record<string, ThumbSet | null>>({});
  const thumbsBusy = useRef(false);
  /** 차례로 다 만드는 중인 파일 (그 파일은 먼저 만들기를 하지 않는다) */
  const thumbsFull = useRef<string | null>(null);
  /** 쓰는 구간을 먼저 만드는 중 */
  const quickBusy = useRef(false);
  /** 먼저 만들기에 실패한 파일 (다시 시도하지 않고 차례로 만들기만) */
  const quickFailed = useRef(new Set<string>());
  /** 차례로 만들기에 실패한 파일 (다시 시도하지 않는다) */
  const fullFailed = useRef(new Set<string>());
  /** 썸네일 하나가 끝날 때마다 올려서 다음 파일로 넘어가게 한다 */
  const [thumbTick, setThumbTick] = useState(0);
  const peakKey = (m: { path: string; duration: number }) => `wave2:${m.path}:${Math.round(m.duration)}`;
  // 타임라인 편집기: 이동 요청과 메뉴에서 부르는 동작
  const [editorSeek, setEditorSeek] = useState<{ time: number; nonce: number } | null>(null);
  const editor = useRef<EditorHandle>(null);
  /** 가운데 미리보기가 재생 중인지 (음악 목록 미리듣기와 동시에 소리 나지 않게) */
  const [editorPlaying, setEditorPlaying] = useState(false);
  const [settings, setSettings] = useState<E.UiSettings>(() => E.sanitizeSettings(load("settings", {})));
  const [presets, setPresets] = useState<Preset[]>(() => parsePresets(localStorage.getItem("presets")));
  // 큐는 넣는다고 바로 시작하지 않는다: "인코딩 시작"을 눌러야 진행하고, 다 끝나면 다시 멈춘다
  const [paused, setPaused] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // 지난 실행이 비정상 종료였으면 안내 (docs/stability-plan.md 2단계)
  const [crash, setCrash] = useState<CrashInfo | null>(null);
  useEffect(() => void invoke<CrashInfo | null>("crash_notice").then(setCrash).catch(() => undefined), []);
  /** 진단 정보(로그·크래시 리포트·환경)를 zip으로 저장. 어디에도 보내지 않는다 */
  const exportDiagnostics = async () => {
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const path = await save({ defaultPath: `Dadumi-diagnostics-${stamp}.zip`, filters: [{ name: t("diag.filter"), extensions: ["zip"] }] });
    if (!path) return;
    try {
      await invoke("export_diagnostics", { path });
      setCrash(null);
      setNotice(t("diag.exported", { file: E.basename(path) }));
      void invoke("reveal_in_finder", { path }).catch(() => undefined);
    } catch (e) {
      setError(t("diag.exportFailed", { error: String(e) }));
    }
  };
  const [tool, setTool] = useState<{ path: string; bundled: boolean } | null>(null);
  useEffect(() => void invoke<{ path: string; bundled: boolean }>("tool_info").then(setTool), []);
  // 이 Mac 정보(인코더 목록) + 환경 점검(실제 시험 인코딩) → 추천 설정과 쓸 수 있는 기능
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [check, setCheck] = useState<CheckReport | null>(null);
  const [checkRunning, setCheckRunning] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  // 기기 프로필: 이 Mac의 디코더·인코더 처리량 (환경 점검 때 재서 저장)
  const [profile, setProfile] = useState<DeviceProfile | null>(() => load<DeviceProfile | null>("deviceProfile", null));
  const [benchStep, setBenchStep] = useState<string | null>(null);
  /** 기기 성능 측정이 도는 중인지 (큐에 넣다가 기다릴 때 무엇을 기다리는지 적는 데 쓴다) */
  const benchRunning = useRef(false);
  /** 기기 성능 측정의 몇 번째 단계인지 (큐에 넣는 중 기다림 표시용) */
  const [benchAt, setBenchAt] = useState<{ i: number; n: number } | null>(null);
  const [notifyOk, setNotifyOk] = useState<boolean | null>(null);
  const firstRun = useRef(!localStorage.getItem("settings"));
  const info = useMemo(() => (sysInfo && check ? withCheck(sysInfo, check) : sysInfo), [sysInfo, check]);
  const rec = useMemo(() => (info ? recommend(info) : null), [info]);
  const caps = useMemo(() => (check ? capsOf(check) : sysInfo ? capsFromInfo(sysInfo) : null), [check, sysInfo]);
  useEffect(() => void invoke<SystemInfo>("system_info").then(setSysInfo), []);
  // 처음 실행(저장된 설정 없음)이면 이 Mac에 맞는 방식을 자동 적용 (점검 결과가 나오면 그것으로 한 번 더)
  useEffect(() => {
    if (!firstRun.current || !rec) return;
    setSettings((st) => ({ ...st, ...rec.settings }));
    if (check) firstRun.current = false; // 점검 결과까지 반영했으면 이후엔 사용자 설정을 건드리지 않는다
  }, [rec, check]);
  // 검증용 자동 적재: DADUMI_SMOKE_DIR 환경변수가 있을 때만 동작 (평소에는 아무 일도 하지 않음)
  const smokeDone = useRef(false);
  // 시험 모드 시나리오가 최신 상태로 부르도록 (비동기로 오래 도는 동안 큐·함수가 바뀐다)
  const smokeLive = useRef<{ chooseSpeed: (p: Project, noAsk?: boolean) => Promise<SpeedChoice>; makeProject: (c: E.Clips, path: string) => Project; queue: Queue; profileOk: () => boolean } | null>(null);
  // 오른쪽 열 탭: 출력 설정 / 인코딩 큐
  const [rightTab, setRightTab] = useState<"settings" | "queue">(() => (localStorage.getItem("rightTab") === "queue" ? "queue" : "settings"));
  useEffect(() => localStorage.setItem("rightTab", rightTab), [rightTab]);
  const [defaultDir, setDefaultDir] = useState<string | null>(null);
  useEffect(() => void invoke<string | null>("default_output_dir").then(setDefaultDir), []);
  const counter = useRef(0);
  const lastDir = useRef<string | null>(localStorage.getItem("lastDir"));

  useEffect(() => localStorage.setItem("music", JSON.stringify(music)), [music]);
  useEffect(() => localStorage.setItem("recentProjects", JSON.stringify(recent)), [recent]);
  useEffect(() => localStorage.setItem("settings", JSON.stringify(settings)), [settings]);
  useEffect(() => localStorage.setItem("presets", JSON.stringify(presets)), [presets]);

  useEffect(() => {
    const un = runner.subscribe((q) => {
      setQueue(q);
      setPaused(runner.isPaused);
    });
    // 다시 켜도 남은 작업은 "인코딩 시작"을 누를 때까지 기다린다
    void runner.init({ paused: true });
    return () => { un(); runner.dispose(); };
  }, [runner]);

  const addPaths = useCallback(async (paths: string[]) => {
    const files = paths.filter((p) => VIDEO_EXT.test(p) || AUDIO_EXT.test(p));
    const result = { added: [] as string[], failed: [] as { file: string; error: string }[], ignored: paths.filter((p) => !files.includes(p)) };
    if (!files.length) return result;
    setBusy(true);
    setError(null);
    for (const path of files) {
      try {
        const info = await invoke<MediaInfo>("probe", { path });
        // 소리만 있는 파일을 영상으로 넣으면 나중에 인코딩이 "스트림 없음"으로 실패한다
        if (!AUDIO_EXT.test(path) && (info.width == null || info.height == null)) throw new Error(t("error.noVideoStream", { name: E.basename(path) }));
        const id = `${Date.now()}-${counter.current++}`;
        if (AUDIO_EXT.test(path)) {
          setMusic((m) => E.addMusic(m, { path, duration: info.duration }, id));
        } else {
          setClips((cs) => E.addClip(cs, clipInfo(path, info), id));
        }
        result.added.push(path);
      } catch (e) {
        setError(`${E.basename(path)}: ${String(e).slice(0, 200)}`);
        result.failed.push({ file: path, error: String(e).slice(0, 200) });
      }
    }
    setBusy(false);
    return result;
  }, [setClips, setMusic]);

  // ───────── 프로젝트 ─────────
  const currentDoc = useMemo(
    () => makeDoc(projectName, withColor(clips), music, settings, outputMode),
    [projectName, clips, music, settings, outputMode, withColor],
  );
  /** 실제로 적용되는 결과 방식 (클립이 하나면 합치기) */
  const mode = effectiveMode(clips, outputMode);
  const currentJson = useMemo(() => serializeProject(currentDoc), [currentDoc]);
  const dirty = projectPath ? currentJson !== savedJson : clips.length > 0;

  const checkMissing = useCallback(async (paths: string[]) => {
    if (!paths.length) return setMissing(new Set());
    const ok = await invoke<boolean[]>("paths_exist", { paths });
    setMissing(new Set(paths.filter((_, i) => !ok[i])));
  }, []);
  const pathsKey = referencedPaths({ clips, music }).join("\n");
  useEffect(() => void checkMissing(pathsKey ? pathsKey.split("\n") : []), [pathsKey, checkMissing]);
  // 외장 드라이브를 다시 연결하고 돌아오면 다시 확인
  useEffect(() => {
    const f = () => void checkMissing(pathsKey ? pathsKey.split("\n") : []);
    window.addEventListener("focus", f);
    return () => window.removeEventListener("focus", f);
  }, [pathsKey, checkMissing]);

  // 음악 크기 맞추기: 곡마다 소리 크기(LUFS)를 한 번 재서 저장해 둔다. 켰을 때만 잰다
  const [loudness, setLoudness] = useState<Record<string, number>>(() => load("loudness", {}));
  // 미리보기 재생의 소리 크기: 인코딩과 같은 원본·음악 크기와 곡마다 크기 맞추기
  const previewMix = useMemo(
    () => ({
      originalVolume: settings.originalVolume ?? 1,
      musicVolume: settings.musicVolume ?? 1,
      gainDb: settings.musicNormalize ? Object.fromEntries(Object.entries(loudness).map(([k, v]) => [k, normalizeGainDb(v)])) : {},
    }),
    [settings.originalVolume, settings.musicVolume, settings.musicNormalize, loudness],
  );
  useEffect(() => localStorage.setItem("loudness", JSON.stringify(loudness)), [loudness]);
  const [loudBusy, setLoudBusy] = useState<string | null>(null);
  const [loudFailed, setLoudFailed] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!settings.musicNormalize || loudBusy) return;
    const todo = music.find((m) => loudness[m.path] === undefined && !missing.has(m.path) && !loudFailed.has(m.path));
    if (!todo) return;
    setLoudBusy(todo.path);
    void invoke<number>("audio_loudness", { path: todo.path })
      .then((v) => setLoudness((l) => ({ ...l, [todo.path]: v })))
      .catch(() => setLoudFailed((f) => new Set(f).add(todo.path)))
      .finally(() => setLoudBusy(null));
  }, [settings.musicNormalize, music, loudness, missing, loudFailed, loudBusy]);

  // 소리 유무를 모르는 원본은 백그라운드로 확인 (파일 정보만 읽어 빠름)
  useEffect(() => {
    const todo = clips.filter((c) => c.hasAudio === undefined && audioInfo[c.path] === undefined && !missing.has(c.path));
    if (!todo.length) return;
    let alive = true;
    void (async () => {
      const got: Record<string, boolean> = {};
      for (const c of todo) {
        try {
          got[c.path] = (await invoke<MediaInfo>("probe", { path: c.path })).has_audio;
        } catch {
          /* 읽지 못하면 다음에 다시 */
        }
      }
      if (alive && Object.keys(got).length) setAudioInfo((m) => ({ ...m, ...got }));
    })();
    return () => { alive = false; };
  }, [clips, audioInfo, missing]);

  // 예전 방식(최대값)으로 저장한 파형은 지운다
  useEffect(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("peaks:")) localStorage.removeItem(k);
  }, []);

  // 음악 파형: 저장된 것은 바로, 없는 것은 하나씩 뽑는다
  useEffect(() => {
    const next: Record<string, Uint8Array> = {};
    for (const m of music) {
      if (peaks[m.path]) continue;
      const saved = localStorage.getItem(peakKey(m));
      if (saved) next[m.path] = Uint8Array.from(atob(saved), (ch) => ch.charCodeAt(0));
    }
    if (Object.keys(next).length) return setPeaks((p) => ({ ...p, ...next }));
    const todo = music.find((m) => !peaks[m.path] && !missing.has(m.path));
    if (!todo || peaksBusy.current) return;
    peaksBusy.current = true;
    // 1초에 10개, 길어도 2만 개까지
    const buckets = Math.min(20000, Math.max(200, Math.ceil(todo.duration * 10)));
    void invoke<number[]>("audio_peaks", { path: todo.path, duration: todo.duration, buckets })
      .then((arr) => {
        const u = Uint8Array.from(arr);
        try {
          localStorage.setItem(peakKey(todo), btoa(String.fromCharCode(...u)));
        } catch {
          /* 저장 공간이 모자라면 이번 실행에서만 쓴다 */
        }
        setPeaks((p) => ({ ...p, [todo.path]: u }));
      })
      .catch(() => setPeaks((p) => ({ ...p, [todo.path]: new Uint8Array(0) })))
      .finally(() => { peaksBusy.current = false; });
  }, [music, peaks, missing]);

  // 색 분석: 아직 결과가 없는 파일을 하나씩 백그라운드로 (파일 여러 지점의 프레임 8개)
  useEffect(() => {
    if (analyzing) return;
    // 아직 분석 안 했거나, 예전 분석이라 하늘 정도(sky)가 없는 파일
    const next = clips.find((c) => {
      const st = colorCache[c.path] ?? c.colorStats;
      return (!st || st.sky === undefined) && !missing.has(c.path) && !colorFailed.current.has(c.path);
    });
    if (!next) return;
    setAnalyzing(next.path);
    void invoke<ColorStats[]>("analyze_color", { path: next.path, duration: next.duration, samples: 8 })
      .then((samples) => {
        const st = summarize(samples);
        if (st) setColorCache((m) => ({ ...m, [next.path]: st }));
        // 결과가 없거나 하늘 정도를 못 쟀으면 다시 시도하지 않는다 (무한 반복 방지)
        if (!st || st.sky === undefined) colorFailed.current.add(next.path);
      })
      .catch(() => colorFailed.current.add(next.path))
      .finally(() => setAnalyzing(null));
  }, [clips, colorCache, missing, analyzing]);

  // 필름스트립 썸네일 (결과는 앱 캐시에 남는다). 두 단계:
  // 1) 타임라인에서 쓰는 구간의 그림을 먼저: 원본의 그 시각으로 바로 건너가 몇십 장 (SD카드 4K 원본도 파일마다 30초 안팎)
  // 2) 그다음 파일 전체를 차례로 2초마다 (키프레임만 읽지만 SD카드의 30분 원본은 20분 넘게 걸린다)
  const ranges = useMemo(() => usedRanges(clips), [clips]);
  useEffect(() => {
    if (quickBusy.current) return;
    const next = clips.find(
      (c) => !missing.has(c.path) && !quickFailed.current.has(c.path) && thumbsFull.current !== c.path && needsQuick(thumbs[c.path], ranges[c.path]),
    );
    if (!next) return;
    quickBusy.current = true;
    const path = next.path;
    void invoke<ThumbSet>("video_thumbs_quick", { path, step: THUMB_STEP, ranges: ranges[path] })
      .then((set) => setThumbs((m) => (m[path] === null || (m[path] && !m[path]!.partial) ? m : { ...m, [path]: set })))
      .catch(() => quickFailed.current.add(path))
      .finally(() => { quickBusy.current = false; setThumbTick((n) => n + 1); });
  }, [clips, thumbs, missing, ranges, thumbTick]);
  useEffect(() => {
    if (thumbsBusy.current) return;
    // 먼저 만들 것이 남아 있으면 기다린다: 같은 원본을 둘이 함께 읽으면 SD카드에서는 먼저 만들기가 두 배 느려진다
    const quickLeft = (c: (typeof clips)[number]) =>
      !missing.has(c.path) && !quickFailed.current.has(c.path) && thumbsFull.current !== c.path && needsQuick(thumbs[c.path], ranges[c.path]);
    if (quickBusy.current || clips.some(quickLeft)) return;
    const next = clips.find((c) => {
      const s = thumbs[c.path];
      return !missing.has(c.path) && !fullFailed.current.has(c.path) && s !== null && (s === undefined || s.partial);
    });
    if (!next) return;
    thumbsBusy.current = true;
    const path = next.path;
    thumbsFull.current = path;
    void invoke<ThumbSet>("video_thumbs", { path, step: THUMB_STEP })
      .then((set) => setThumbs((m) => ({ ...m, [path]: set })))
      // 실패하면 다시 시도하지 않는다 (그 파일은 먼저 만든 그림까지만, 없으면 색 막대로)
      .catch(() => {
        fullFailed.current.add(path);
        setThumbs((m) => (m[path] ? m : { ...m, [path]: null }));
      })
      .finally(() => { thumbsBusy.current = false; thumbsFull.current = null; setThumbTick((n) => n + 1); });
  }, [clips, thumbs, missing, ranges, thumbTick]);

  // 미리보기용 사본(core/proxy): 썸네일을 다 만든 뒤 하나씩, 재생할 수 없는 파일 먼저. 결과는 앱 캐시에 남는다.
  // 긴 원본은 몇 분 걸리고, 큐가 인코딩하는 동안은 Rust가 멈춰 두었다가 이어서 만든다
  const [proxies, setProxies] = useState<Record<string, string | null>>({});
  const [proxyProg, setProxyProg] = useState<Record<string, ProxyProgress>>({});
  const proxyBusy = useRef(false);
  const [proxyTick, setProxyTick] = useState(0);
  useEffect(() => {
    const un = listen<{ path: string } & ProxyProgress>("proxy-progress", (e) =>
      setProxyProg((m) => ({ ...m, [e.payload.path]: { ratio: e.payload.ratio, paused: e.payload.paused } })),
    );
    return () => void un.then((f) => f());
  }, []);
  useEffect(() => {
    if (proxyBusy.current || quickBusy.current || thumbsBusy.current) return;
    const paths = [...new Set(clips.filter((c) => !missing.has(c.path)).map((c) => c.path))];
    // 썸네일 먼저 (같은 원본을 함께 읽으면 SD카드에서 둘 다 느려진다): 다 만들었거나 실패한 뒤에
    const thumbsDone = (p: string) => thumbs[p] === null || (thumbs[p] && !thumbs[p]!.partial) || fullFailed.current.has(p);
    if (!paths.every(thumbsDone)) return;
    const next = nextProxy(paths, (p) => p in proxies);
    if (!next) return;
    proxyBusy.current = true;
    setProxyProg((m) => ({ ...m, [next]: { ratio: 0, paused: false } }));
    void invoke<string | null>("video_proxy", { path: next })
      // null: 사본이 필요 없는 파일 (작고 재생되는 파일)
      .then((file) => setProxies((m) => ({ ...m, [next]: file })))
      // 실패하면 다시 시도하지 않는다 (끌 때는 원본으로, 재생할 수 없는 파일은 미리보기 없이)
      .catch(() => setProxies((m) => ({ ...m, [next]: null })))
      .finally(() => {
        proxyBusy.current = false;
        setProxyProg(({ [next]: _, ...rest }) => rest);
        setProxyTick((n) => n + 1);
      });
  }, [clips, thumbs, proxies, missing, proxyTick, thumbTick]);
  // 만드는 중에도 그때까지 만든 그림을 보여 준다
  useEffect(() => {
    const un = listen<{ path: string; set: ThumbSet }>("thumbs-progress", (e) => {
      const { path, set } = e.payload;
      setThumbs((m) => {
        const next = withProgress(m[path], set);
        return next === m[path] ? m : { ...m, [path]: next as ThumbSet };
      });
    });
    return () => void un.then((f) => f());
  }, []);

  /** 프로젝트에 적힌 색 분석값을 캐시에 넣는다 (이미 하늘 정도까지 잰 캐시는 프로젝트의 예전 값으로 덮지 않는다) */
  const seedColors = useCallback((doc: ProjectDoc) => {
    const seeded = Object.fromEntries(doc.clips.filter((c) => c.colorStats).map((c) => [c.path, c.colorStats!]));
    if (Object.keys(seeded).length)
      setColorCache((m) => ({ ...m, ...Object.fromEntries(Object.entries(seeded).filter(([k]) => m[k]?.sky === undefined)) }));
  }, []);

  const applyDoc = useCallback((doc: ProjectDoc, path: string | null, snapshot: string | null) => {
    seedColors(doc);
    setHist(H.initHistory({ clips: doc.clips, music: doc.music }));
    setSettings(doc.settings);
    setOutputMode(doc.mode);
    setProjectName(doc.name);
    setProjectPath(path);
    setSavedJson(snapshot);
  }, [seedColors]);

  const addRecent = (p: string) => setRecent((r) => [p, ...r.filter((x) => x !== p)].slice(0, RECENT_MAX));

  // 자동 보관: 편집할 때마다(0.8초 뒤) 마지막 상태를 앱 데이터에 저장 → 다시 켜면 복원
  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => {
      const slot = JSON.stringify({ doc: currentDoc, filePath: projectPath, fileSnapshot: savedJson });
      void invoke("save_current_project", { json: slot }).then(() => setAutosaved(true)).catch(() => undefined);
    }, 800);
    return () => clearTimeout(t);
  }, [currentDoc, projectPath, savedJson]);

  /** 저장하지 않은 변경을 버려도 되는지 묻는다 */
  const confirmDiscard = async (action: "open" | "new") => {
    if (!dirty || (!clips.length && !projectPath)) return true;
    return ask(t(`confirmDiscard.${action}.message`), {
      title: "Dadumi", kind: "warning", okLabel: t(`confirmDiscard.${action}.ok`), cancelLabel: t("cancel"),
    });
  };

  /** 프로젝트 글(JSON)을 읽는다. 직접 쓴 파일(경로만 있는 클립·곡)이면 빠진 원본 정보를 ffprobe로 채운다. 앱이 저장한 파일은 그대로 */
  const readDoc = (text: string) =>
    completeProject(parseProjectDraft(text), async (path) => {
      const { path: _p, ...rest } = clipInfo(path, await invoke<MediaInfo>("probe", { path }));
      return rest;
    });

  /** 프로젝트 파일 열기. 열지 못하면 화면에 알리고, rethrow면 부른 쪽(에이전트)에도 오류를 넘긴다 */
  const openPath = async (p: string, rethrow = false): Promise<{ failed: string[] } | null> => {
    try {
      const text = await invoke<string>("read_project_file", { path: p });
      const { doc, failed, incomplete } = await readDoc(text);
      // 정보를 채운 파일은 저장 전까지 "변경 있음"으로 둔다 (저장하면 채운 정보가 파일에 남는다)
      applyDoc(doc, p, incomplete ? null : serializeProject(doc));
      addRecent(p);
      setError(failed.length ? t("project.skipped", { files: failed.map(E.basename).join(", ") }) : null);
      setNotice(t("project.opened", { name: projectNameFromPath(p) }));
      return { failed };
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setRecent((r) => r.filter((x) => x !== p));
      if (rethrow) throw e;
      return null;
    }
  };

  const openProject = async (p?: string) => {
    if (!(await confirmDiscard("open"))) return;
    const path = p ?? (await open({ multiple: false, filters: [{ name: t("filter.project"), extensions: PROJECT_EXTS }] }));
    if (typeof path === "string") await openPath(path);
  };

  const newProject = async () => {
    if (!(await confirmDiscard("new"))) return;
    // 음악과 출력 설정은 보통 다음 영상에도 그대로 쓰므로 유지
    applyDoc(makeDoc(UNTITLED, [], music, settings), null, null);
  };

  const saveProject = async (as = false) => {
    let p = projectPath;
    if (!p || as) {
      const dir = localStorage.getItem("lastProjectDir");
      const r = await save({
        defaultPath: `${dir ? dir + "/" : ""}${isUntitled(projectName) ? t("untitled") : projectName}.${PROJECT_EXT}`,
        filters: [{ name: t("filter.project"), extensions: [PROJECT_EXT] }],
      });
      if (!r) return;
      p = withProjectExt(r);
      localStorage.setItem("lastProjectDir", p.slice(0, p.lastIndexOf("/")));
    }
    try {
      await writeProjectTo(p);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    }
  };

  /** 지금 프로젝트를 이 경로에 쓰고, 그 파일을 프로젝트 파일로 삼는다 (실패하면 오류를 던진다) */
  const writeProjectTo = async (p: string) => {
    const name = isUntitled(projectName) ? projectNameFromPath(p) : projectName;
    const json = serializeProject(makeDoc(name, clips, music, settings, outputMode));
    await invoke("write_project_file", { path: p, json });
    setProjectName(name);
    setProjectPath(p);
    setSavedJson(json);
    addRecent(p);
    setNotice(t("project.saved", { name: projectNameFromPath(p) }));
  };

  const doUndo = () => {
    // 글자 입력 중이면 입력칸의 실행 취소
    const t = document.activeElement as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return void document.execCommand("undo");
    setHist(H.undo);
  };
  const doRedo = () => {
    const t = document.activeElement as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return void document.execCommand("redo");
    setHist(H.redo);
  };

  const newId = () => `${Date.now()}-${counter.current++}`;
  /** 선택한 조각으로 컴파운드 만들기 (떨어져 있으면 안내) */
  const makeCompoundFrom = async (keys: PieceKey[]) => {
    const r = makeCompound(clips, keys, newId);
    if (typeof r === "string") return setError(r);
    setError(null);
    if (r === clips) return;
    // 컴파운드는 타임라인 시간을 바꾸지 않으므로, 첫 선택 조각의 위치로 새 컴파운드를 찾는다
    const b0 = E.timeline(clips).blocks.find((b) => keys.some((k) => k.clipId === b.clipId && Math.abs(k.start - b.start) < 1e-6));
    const at = b0 ? locate(r, b0.offset + Math.min(0.01, b0.length / 2)) : null;
    const u = at ? unitOf(r, at.clipId) : null;
    if (!u?.compound) return setClips(() => r);
    const name = unitName(r, u);
    // 이미 한 컴파운드 안의 조각만 고른 경우(나뉜 조각 붙이기)는 묻지 않는다
    const already = new Set(keys.map((k) => clips.find((c) => c.id === k.clipId)?.compound));
    if (!(already.size === 1 && [...already][0])) {
      const members = r.slice(u.first, u.last + 1);
      const len = E.timeline(members).total;
      const nPieces = E.timeline(members).blocks.length;
      const style = members[0].colorStyle;
      const ownBefore = clips.some((c) => c.colorStyle && members.some((m) => m.path === c.path));
      const styleNote = style
        ? t("compound.styleInherit", { style: style === "none" ? t("noCorrection") : COLOR_STYLES.find((x) => x.id === style)?.label })
        : ownBefore
          ? t("compound.styleDropped")
          : t("compound.styleProject");
      const ok = await ask(
        [
          t("compound.summary", {
            name,
            files: t("compound.files", { count: new Set(members.map((m) => m.path)).size }),
            pieces: t("compound.pieces", { count: nPieces }),
            length: E.formatTime(len),
          }),
          "",
          t("compound.bulletUnit"),
          t("compound.bulletColor", { styleNote }),
          t("compound.bulletEdit"),
          t("compound.bulletFinal"),
        ].join("\n"),
        { title: t("compound.title"), kind: "warning", okLabel: t("compound.ok"), cancelLabel: t("cancel") },
      );
      if (!ok) return;
    }
    setClips((cs) => (cs === clips ? r : cs));
    setNotice(t("compound.made", { name }));
  };
  const compoundEverything = () => void makeCompoundFrom(E.timeline(clips).blocks.map(pieceKey));

  const relink = async (id: string) => {
    const r = await open({ multiple: false, filters: [{ name: t("filter.video"), extensions: ["mp4", "mov", "m4v", "mkv", "avi", "mts", "m2ts"] }] });
    if (typeof r !== "string") return;
    try {
      const info = await invoke<MediaInfo>("probe", { path: r });
      setClips((cs) => E.relinkClip(cs, id, clipInfo(r, info)));
    } catch (e) {
      setError(`${E.basename(r)}: ${String(e).slice(0, 200)}`);
    }
  };

  const showShortcuts = () => void message(t("shortcuts.body"), { title: t("shortcuts.title") });

  // 메뉴 명령 → 최신 상태의 처리기를 부른다
  const handlers = useRef({ newProject, openProject, saveProject, doUndo, doRedo });
  handlers.current = { newProject, openProject, saveProject, doUndo, doRedo };
  const commandRef = useRef<(cmd: string) => void>(() => undefined);
  commandRef.current = (cmd: string) => {
    const ed = editor.current;
    switch (cmd) {
      case "new": return void newProject();
      case "open": return void openProject();
      case "save": return void saveProject();
      case "save-as": return void saveProject(true);
      case "add-video": return void pick("video");
      case "add-music": return void pick("audio");
      case "undo": return doUndo();
      case "redo": return doRedo();
      case "split": return ed?.split();
      case "delete-pieces": return ed?.deleteSelected();
      case "merge-selected": return ed?.mergeSelected();
      case "merge-all": return compoundEverything();
      case "select-pieces": return ed?.selectAll();
      case "clear-selection": return ed?.clearSelection();
      case "play": return ed?.togglePlay();
      case "go-start": return ed?.goStart();
      case "go-end": return ed?.goEnd();
      case "mark-in": return ed?.markIn();
      case "mark-out": return ed?.markOut();
      case "cut-range": return ed?.cutRange();
      case "enqueue": return void enqueue();
      case "queue-pause": return togglePause();
      case "clear-finished": return void runner.clearFinished();
      case "recommend": return void (rec && setSettings((st) => ({ ...st, ...rec.settings })));
      case "shortcuts": return showShortcuts();
      case "self-check": return void runCheck(true);
      case "check-update":
      case "update-install": return updater.checkNow();
      case "release-page": return void openUrl(RELEASES_URL);
      case "export-diagnostics": return void exportDiagnostics();
    }
  };
  useEffect(() => {
    const un = listen<string>("menu-command", (e) => commandRef.current(e.payload));
    return () => void un.then((f) => f());
  }, []);

  // 실행 중인 작업이 있는지 앱(Rust)에 알려, 종료 시 확인 창을 띄울지 판단하게 한다
  const queueBusy = queue.some((j) => j.status === "running");
  const activeJobs = queue.filter((j) => j.status === "running" || j.status === "queued").length;
  const waitingJobs = queue.filter((j) => j.status === "queued").length;
  useEffect(() => {
    void invoke("set_busy", { busy: queueBusy });
  }, [queueBusy]);

  // 인코딩 중 창 닫기/Cmd+Q: 앱이 종료를 막고 이 확인을 요청한다
  useEffect(() => {
    const un = listen("exit-requested", async () => {
      // 이 처리기는 한 번만 등록되므로 그때의 t가 아니라 지금 언어로 번역한다
      const tt = i18n.getFixedT(null, "app");
      const yes = await ask(tt("exit.message"), {
        title: tt("exit.title"),
        kind: "warning",
        okLabel: tt("exit.ok"),
        cancelLabel: tt("exit.cancel"),
      });
      if (yes) await invoke("quit_now");
    });
    return () => void un.then((f) => f());
  }, []);

  // 시작: 실행 인자·Finder/`open`으로 받은 프로젝트 파일 열기, 없으면 마지막 자동 보관 상태 복원 → 이후 영상/음악 인자 추가
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const files = await invoke<string[]>("startup_files");
      const proj = files.find(isProjectPath);
      if (proj) {
        await handlers.current.openProject(proj);
      } else {
        const slot = await invoke<string | null>("load_current_project").catch(() => null);
        if (slot) {
          try {
            const v = JSON.parse(slot);
            applyDoc(parseProject(JSON.stringify(v.doc)), v.filePath ?? null, v.fileSnapshot ?? null);
          } catch {
            /* 손상된 자동 보관은 무시 */
          }
        }
      }
      restored.current = true;
      const media = files.filter((f) => !isProjectPath(f));
      if (media.length) await addPaths(media);
    })();
  }, [addPaths, applyDoc]);

  // 켜져 있는 동안 Finder·`open` 명령으로 파일을 받으면: 프로젝트는 열고(저장 안 한 변경이 있으면 확인), 영상·음악은 추가
  useEffect(() => {
    const un = listen<string[]>("open-files", async (e) => {
      const proj = e.payload.find(isProjectPath);
      if (proj) await handlers.current.openProject(proj);
      const media = e.payload.filter((f) => !isProjectPath(f));
      if (media.length) await addPaths(media);
    });
    return () => void un.then((f) => f());
  }, [addPaths]);

  useEffect(() => {
    const un = getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "drop") void addPaths(e.payload.paths);
    });
    return () => void un.then((f) => f());
  }, [addPaths]);

  const pick = async (kind: "video" | "audio") => {
    const exts = kind === "video" ? ["mp4", "mov", "m4v", "mkv", "avi", "mts", "m2ts"] : ["mp3", "wav", "m4a", "aac", "flac", "ogg", "aif", "aiff"];
    const r = await open({ multiple: true, filters: [{ name: kind === "video" ? t("filter.video") : t("filter.audio"), extensions: exts }] });
    if (r) await addPaths(Array.isArray(r) ? r : [r]);
  };

  /** 보정에 쓸 통계: 파일은 그 파일 것, 컴파운드는 구성원 가중 평균 하나 */
  const statsFor = useMemo(() => unitStats(clips, (c) => colorCache[c.path] ?? c.colorStats), [clips, colorCache]);
  /** 목록 한 줄(파일 또는 컴파운드)의 색 보정 요약 */
  const colorInfo = (c: E.EditorClip): string | null => {
    if (settings.color === "none") return null;
    const mine = c.compound ? t("thisCompound") : t("thisFile");
    if (c.colorStyle === "none") return t("color.none", { scope: mine });
    if (settings.color === "lut") return settings.lutPath ? t("color.lut", { file: E.basename(settings.lutPath) }) : t("color.lutMissing");
    const members = c.compound ? clips.filter((x) => x.compound === c.compound) : [c];
    if (members.some((x) => analyzing === x.path)) return t("color.analyzing");
    const st = statsFor(c);
    if (!st) return members.some((x) => colorFailed.current.has(x.path)) ? t("color.failed") : t("color.waiting");
    const waiting = members.filter((x) => !(x.colorStats ?? colorCache[x.path])).length;
    const chosen = c.colorStyle ?? settings.colorStyle ?? "auto";
    const style = COLOR_STYLES.find((x) => x.id === resolveStyle(chosen, st))?.label;
    const sky = resolveStyle(chosen, st) === "clear" ? t("color.sky") : "";
    const desc = describeColor(colorParams(st, settings.colorStrength ?? 0.7, chosen));
    const head = c.colorStyle ? t("color.summaryScoped", { style, scope: mine, desc }) : t("color.summary", { style, desc });
    return `${head}${sky}${waiting ? t("color.waitingCount", { count: waiting }) : ""}`;
  };
  const previewFilters = useMemo(() => {
    if (settings.color !== "auto") return {};
    const m: Record<string, string> = {};
    for (const c of clips) {
      const st = statsFor(c);
      if (!st || c.colorStyle === "none") continue;
      const style = c.colorStyle ?? settings.colorStyle ?? "auto";
      if (styleFilter(st, settings.colorStrength ?? 0.7, style)) m[c.id] = cssPreview(st, settings.colorStrength ?? 0.7, style);
    }
    return m;
  }, [clips, statsFor, settings.color, settings.colorStrength, settings.colorStyle]);

  /** 스타일 비교 창 열기: 지금 재생 위치의 파일 (없으면 첫 파일 중간) */
  const openCompare = () => {
    const selection = editor.current?.selectedClipIds() ?? [];
    let cur = editor.current?.current() ?? (clips[0] ? { clipId: clips[0].id, source: clips[0].duration / 2 } : null);
    // 선택한 조각이 있고 지금 위치가 그 밖이면, 선택의 첫 파일 장면으로 비교
    if (cur && selection.length && !selection.includes(cur.clipId)) {
      const f = clips.find((x) => x.id === selection[0])!;
      const seg = f.segments[0];
      cur = { clipId: f.id, source: seg ? (seg.start + seg.end) / 2 : f.duration / 2 };
    }
    if (!cur) return setError(t("error.nothingToCompare"));
    const c = clips.find((x) => x.id === cur!.clipId);
    if (!c || !statsFor(c)) return setError(t("error.colorNotReady"));
    setCompare({ ...cur, selection });
  };

  /** 왼쪽 목록에서 파일을 누르면 타임라인에서 그 파일의 첫 조각으로 이동 */
  const focusClip = (id: string) => {
    const b = E.timeline(clips).blocks.find((x) => x.clipId === id);
    if (b) setEditorSeek({ time: b.offset, nonce: counter.current++ });
  };
  const { total: videoTotal } = useMemo(() => E.timeline(clips), [clips]);


  // 현재 설정으로 만들 수 있는지 검사 (에러/경고 표시)
  const issues = useMemo(() => {
    if (!clips.length) return { errors: [], warnings: [] };
    const modeErr = caps ? modeProblem(settings, caps) : null;
    if (modeErr) return { errors: [modeErr], warnings: [] };
    const miss = [...missing].filter((p) => clips.some((c) => c.path === p) || music.some((m) => m.path === p));
    if (miss.length)
      return { errors: [t("error.missingFiles", { count: miss.length, files: miss.map(E.basename).join(", ") })], warnings: [] };
    try {
      const p = E.toProject(withColor(clips), E.toMusicRefs(music, loudness), E.resolveOutput(settings, clips, "/x.mp4"));
      return { errors: [], warnings: buildCommand(p).warnings };
    } catch (e) {
      return { errors: [String(e instanceof Error ? e.message : e)], warnings: [] };
    }
    // t: 언어를 바꾸면 경고·오류 문구도 다시 만든다
  }, [clips, music, settings, missing, withColor, caps, loudness, t]);

  const togglePause = () => {
    if (runner.isPaused && runner.isMeasuring) setNotice(t("notice.measuringWait"));
    void runner.setPaused(!runner.isPaused);
  };

  useEffect(() => {
    if (smokeDone.current || !clips.length) return;
    smokeDone.current = true;
    void Promise.all([invoke<string | null>("smoke_dir"), invoke<string | null>("smoke_scenario")]).then(async ([dir, scen]) => {
      if (!dir) return;
      if (scen) return smokeScenario(scen, dir);
      const c = { ...clips[0], segments: [] };
      const cs = E.addSegment(E.addSegment([c], c.id, 100, 106), c.id, 300, 306);
      const project = E.toProject(cs, E.toMusicRefs(music, loudness), E.resolveOutput(settings, cs, `${dir}/smoke-auto.mp4`));
      await runner.add(project, "smoke-auto");
      // 동시 인코딩 경로: 80초 (구간 두 개), 둘로 나눠 동시에
      const cp = E.addSegment(E.addSegment([c], c.id, 100, 140), c.id, 300, 340);
      const pp = E.toProject(cp, E.toMusicRefs(music, loudness), E.resolveOutput(settings, cp, `${dir}/smoke-parallel.mp4`));
      // 속도 기억 경로도 함께: 예상 속도와 조건 키를 붙여 넣는다 (끝나면 실제 속도가 기억되는지 확인용)
      const par = { ...pp, output: { ...pp.output, parallel: 2, vtQuality: 50 } };
      await runner.add(par, "smoke-parallel", 3.3, cacheKey(par));
      const one = { ...pp, output: { ...pp.output, path: `${dir}/smoke-single.mp4`, vtQuality: 50 } };
      await runner.add(one, "smoke-single", 9.9, cacheKey(one));
      // 시험 모드는 자동 확인용이라 누르지 않아도 바로 시작한다 (보통 실행에서는 사용자가 "인코딩 시작"을 눌러야 시작)
      await runner.setPaused(false);
    });
  }, [clips, music, settings, runner]);

  /**
   * 시험 모드 시나리오 (DADUMI_SMOKE_SCENARIO, 12·13절의 확인용). 큐에 넣을 때의 방식 선택(chooseSpeed)을 실제 앱 그대로 거치고,
   * 고른 방식·예상 시간·걸린 시간을 DADUMI_SMOKE_LOG에 남긴다. 평소 실행에서는 돌지 않는다.
   * - h264: H.264 하드웨어 출력 80초를 직접 측정한 뒤 둘로 나눠 / 한 번에
   * - long: 지금 프로젝트 전체를 한 번에 / 나눠서 (같은 시점의 예상 시간으로), 첫 작업 인코딩 중에 80초 작업 두 개를 큐에 넣기
   * - cancel: 80초 한 번에 인코딩을 15초째 취소하고 이어서 성공하는 작업, 3회
   * - writes: 출력 폴더 쓰기 시험 20번
   * - plan: 기기 측정이 끝나기를 기다렸다가 지금 프로젝트 전체로 방식만 고른다 (인코딩 없음)
   * - relearn: 지금 프로젝트 전체를 한 번에만 인코딩해 작업 기록을 남긴 뒤, 같은 조건으로 방식을 다시 고른다
   *   (기록한 한 번에 속도가 직접 잰 값보다 우선하는지, 14절)
   */
  const smokeScenario = async (scen: string, dir: string) => {
    const log = (o: unknown) => invoke("smoke_log", { line: `${new Date().toISOString()} ${typeof o === "string" ? o : JSON.stringify(o)}` }).catch(() => undefined);
    const live = () => smokeLive.current!;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const job = (name: string) => live().queue.find((j) => j.name === name);
    const waitEncoding = async (name: string, sec: number) => {
      for (;;) {
        const j = job(name);
        if (j && j.status !== "running" && j.status !== "queued") return false;
        if (j?.status === "running" && j.encodeStartedAt && Date.now() - j.encodeStartedAt > sec * 1000) return true;
        await sleep(300);
      }
    };
    // 색 분석이 끝나기 전후로 색 보정과 조건 키(맑은 날 여부)가 달라지므로, 모든 클립의 색 통계가 생길 때까지 기다린다 (최대 2분)
    const waitColor = async () => {
      for (let i = 0; i < 240 && !live().makeProject(clips, `${dir}/x.mp4`).clips.every((c) => c.colorStats); i++) await sleep(500);
    };
    const choose = async (label: string, p: Project) => {
      const t = Date.now();
      const r = await live().chooseSpeed(p, true);
      await log({ choose: label, sec: (Date.now() - t) / 1000, why: r?.why, pick: r?.option?.id, split: r?.plan?.split, opts: r?.plan?.options.map((o) => ({ id: o.id, speed: +o.speed.toFixed(3), est: Math.round(o.estSec) })), note: r?.note });
      return r;
    };
    const c = { ...clips[0], segments: [] };
    const cp = E.addSegment(E.addSegment([c], c.id, 100, 140), c.id, 300, 340);
    const h264 = { ...settings, encodeMode: "fixed" as const, codec: "h264_videotoolbox" as const };
    try {
      await log(`start ${scen}`);
      if (scen === "h264") {
        const pp = E.toProject(cp, E.toMusicRefs(music, loudness), E.resolveOutput(h264, cp, `${dir}/smoke-parallel.mp4`));
        // 프로필을 쓰지 않는 코덱이라 기록이 없으면 직접 잰다. 기록이 있어도 재도록 표시해 그 경로를 거친다
        localStorage.setItem("speedReprobe", JSON.stringify({ ...load<Record<string, boolean>>("speedReprobe", {}), [cacheKey(pp)]: true }));
        await choose("h264", pp);
        await runner.add({ ...pp, output: { ...pp.output, parallel: 2 } }, "smoke-parallel");
        await runner.add({ ...pp, output: { ...pp.output, path: `${dir}/smoke-single.mp4` } }, "smoke-single");
        await runner.setPaused(false);
      } else if (scen === "writes") {
        // 출력 폴더 쓰기 시험을 20번 (NAS에 시험 파일이 남는지 확인용)
        for (let i = 0; i < 20; i++) {
          const mbps = await measurer.writeSpeed(dir).catch((e) => `오류 ${e}`);
          await log(`write ${i} ${typeof mbps === "number" ? mbps.toFixed(1) : mbps}`);
          await sleep(500);
        }
      } else if (scen === "plan") {
        // 기기 측정이 끝나 지금 ffmpeg의 프로필이 생길 때까지 기다린 뒤, 지금 프로젝트 전체로 방식만 고른다 (인코딩하지 않음)
        for (let i = 0; i < 240 && !live().profileOk(); i++) await sleep(500);
        await log(`profile ${live().profileOk() ? "ok" : "없음"} ${localStorage.getItem("deviceProfile")}`);
        await choose("plan", live().makeProject(clips, `${dir}/plan.mp4`));
      } else if (scen === "relearn") {
        for (let i = 0; i < 240 && !live().profileOk(); i++) await sleep(500);
        await waitColor();
        const p = live().makeProject(clips, `${dir}/relearn-single.mp4`);
        await log({ key: cacheKey(p) });
        const r = await choose("relearn-1", p);
        const one = r?.plan?.options.find((x) => x.id === "single");
        const analysis = learnedSpeed(live().queue).analysis;
        const speed = one ? projectDuration(p) / Math.max(1, one.estSec - (p.output.autoQuality ? analysis : 0)) : undefined;
        await runner.add(one ? applyOption(p, one) : p, "relearn-single", speed, cacheKey(p));
        await runner.setPaused(false);
        for (;;) {
          const j = job("relearn-single");
          if (j && (j.status === "done" || j.status === "failed")) {
            await log({ job: j.name, status: j.status, encodeSec: j.encodeStartedAt && j.finishedAt ? (j.finishedAt - j.encodeStartedAt) / 1000 : null, speed: j.encodeStartedAt && j.finishedAt ? +(projectDuration(j.project) / ((j.finishedAt - j.encodeStartedAt) / 1000)).toFixed(3) : null });
            break;
          }
          await sleep(1000);
        }
        await sleep(3000); // 끝난 작업의 속도를 기억하는 effect가 돈 뒤
        await log({ book: load<SpeedBook>("speedBook", {})[cacheKey(p)] });
        await choose("relearn-2", live().makeProject(clips, `${dir}/relearn-2.mp4`));
      } else if (scen === "long") {
        await waitColor();
        const p = live().makeProject(clips, `${dir}/long-single.mp4`);
        const r = await choose("long", p);
        const dur = projectDuration(p);
        const analysis = learnedSpeed(live().queue).analysis;
        for (const id of ["single", "parallel"] as const) {
          const o = r?.plan?.options.find((x) => x.id === id);
          if (!o) continue;
          const q = applyOption(id === "single" ? p : { ...p, output: { ...p.output, path: `${dir}/long-parallel.mp4` } }, o);
          const speed = dur / Math.max(1, o.estSec - (q.output.autoQuality ? analysis : 0));
          await runner.add(q, `long-${id} est=${Math.round(o.estSec)}`, speed, cacheKey(q));
        }
        await runner.setPaused(false);
        // 첫 작업이 인코딩하는 중에 큐에 넣기: 기록·프로필만으로 정하고 측정 ffmpeg를 띄우지 않아야 한다
        const first = live().queue.find((j) => j.name.startsWith("long-"))!.name;
        if (await waitEncoding(first, 60)) {
          for (const [label, s] of [["busy-hevc", settings], ["busy-h264", h264]] as const) {
            const bp = live().makeProject(cp, `${dir}/${label}.mp4`);
            const bq = { ...bp, output: E.resolveOutput(s, cp, `${dir}/${label}.mp4`) };
            const r2 = await choose(label, bq);
            const q2 = r2?.option ? applyOption(bq, r2.option) : bq;
            await runner.add(q2, label, r2?.speed, r2?.key);
          }
        } else await log(`${first} 인코딩 60초 전에 끝남`);
      } else if (scen === "cancel") {
        for (let k = 1; k <= 3; k++) {
          const pc = E.toProject(cp, E.toMusicRefs(music, loudness), E.resolveOutput(settings, cp, `${dir}/cancel-${k}.mp4`));
          await runner.add({ ...pc, output: { ...pc.output, vtQuality: 50 } }, `cancel-${k}`);
          await runner.add({ ...pc, output: { ...pc.output, path: `${dir}/ok-${k}.mp4`, vtQuality: 50 } }, `ok-${k}`);
        }
        await runner.setPaused(false);
        for (let k = 1; k <= 3; k++) {
          if (!(await waitEncoding(`cancel-${k}`, 15))) continue;
          await log(`cancel-${k} 취소 요청`);
          await runner.cancel(job(`cancel-${k}`)!.id);
        }
      }
      await log(`scenario ${scen} queued`);
    } catch (e) {
      await log(`error ${String(e instanceof Error ? e.message : e)}`);
    }
  };

  // ───────── 큐에 추가 (출력 폴더 + 파일명 규칙, 저장 창 없이) ─────────
  const outDir = settings.outputDir ?? defaultDir ?? "";

  // ───────── 환경 점검 ─────────
  const runCheck = useCallback(async (show: boolean) => {
    if (show) setCheckOpen(true);
    setCheckRunning(true);
    try {
      // 앱을 켤 때의 자동 점검은 macOS가 허용을 묻는 출력 폴더(외장·NAS, 문서 등)를 건드리지 않는다 (켜자마자 권한 창이 뜨지 않게).
      // 그런 폴더는 "다시 점검"이나 큐에 넣을 때 확인한다
      const target = settings.askEachTime ? null : outDir || null;
      const defer = !show && target !== null && isProtectedPath(target);
      const got = await invoke<CheckReport>("self_check", { outDir: defer ? null : target });
      const r: CheckReport = defer ? { ...got, outDir: target, outDeferred: true } : got;
      setCheck(r);
      const n = await isPermissionGranted().catch(() => null);
      setNotifyOk(n);
      // 첫 실행이거나 이대로는 인코딩할 수 없으면 자동으로 보여 준다
      const worst = worstLevel(checkRows(r, { askEachTime: settings.askEachTime, notification: n }));
      if (!localStorage.getItem("selfCheckSeen") || worst === "fail") setCheckOpen(true);
      localStorage.setItem("selfCheckSeen", "1");
      // 기기 프로필: 없거나 오래됐거나 직접 다시 점검할 때, 인코딩이 돌고 있지 않으면 잰다 (20초쯤)
      const id = `${r.ffmpegPath}|${r.ffmpegVersion ?? ""}`;
      const have = load<DeviceProfile | null>("deviceProfile", null);
      // ffmpeg가 바뀌었거나 오래된 프로필은 바로 버린다 (다시 재지 못하고 넘어가도 옛 값으로 고르지 않게)
      if (!profileValid(have, id, Date.now())) setProfile(null);
      const idle = !runner.queue.some((j) => j.status === "running");
      if (r.hevcError === null && idle && (show || !profileValid(have, id, Date.now()))) {
        setCheckRunning(false);
        // 시작하자마자 재면 미리보기 영상을 여는 것과 겹친다: 자동으로 잴 때는 잠깐 기다린다
        if (!show) await new Promise((res) => setTimeout(res, 5000));
        if (runner.queue.some((j) => j.status === "running")) return;
        try {
          // 재는 동안은 큐가 새 작업을 시작하지 않는다 (겹치면 프로필이 틀어지고 인코딩도 느려진다)
          const p = await runner.whileMeasuring(async () => {
            benchRunning.current = true;
            return runDeviceBench(
              {
                run: (args) => invoke<{ ok: boolean; output: string }>("run_ffmpeg", { jobId: "devbench", args }),
                speed: (runs) => invoke<number>("measure_speed", { runs, warmup: 0.7 }),
                remove: (path) => invoke("remove_temp_file", { path }),
              },
              await invoke<string>("temp_dir"), id, Date.now(), (label, i, n) => {
                setBenchStep(label);
                setBenchAt({ i, n });
              },
            );
          });
          localStorage.setItem("deviceProfile", JSON.stringify(p));
          setProfile(p);
        } catch (e) {
          setNotice(t("error.benchFailed", { error: String(e instanceof Error ? e.message : e).slice(0, 120) }));
        } finally {
          benchRunning.current = false;
          setBenchStep(null);
          setBenchAt(null);
        }
      }
    } catch (e) {
      setError(t("error.checkFailed", { error: String(e).slice(0, 200) }));
    } finally {
      setCheckRunning(false);
    }
  }, [settings.askEachTime, outDir, runner, t]);
  const checkStarted = useRef(false);
  useEffect(() => {
    // 기본 출력 폴더를 알게 된 뒤 한 번 점검
    if (checkStarted.current || defaultDir === null) return;
    checkStarted.current = true;
    void runCheck(false);
  }, [defaultDir, runCheck]);
  const problem = caps ? modeProblem(settings, caps) : null;
  const projectLabel = isUntitled(projectName) ? "" : projectName;
  const namePreview = useMemo(
    () => `${outDir}/${fileNameFromRule(settings.nameRule, { project: projectLabel, firstPath: clips[0]?.path ?? "", today: new Date() })}`,
    [outDir, settings.nameRule, projectLabel, clips],
  );

  const pickLut = async () => {
    const r = await open({ multiple: false, filters: [{ name: t("filter.lut"), extensions: ["cube"] }] });
    if (typeof r === "string") setSettings((st) => ({ ...st, color: "lut", lutPath: r }));
  };

  const pickOutputDir = async () => {
    const r = await open({ directory: true, multiple: false, defaultPath: outDir || undefined });
    if (typeof r === "string") setSettings((st) => ({ ...st, outputDir: r }));
  };

  /** 출력 경로 정하기: 규칙으로 이름을 만들고, 큐에 잡혔거나 이미 있는 이름이면 _2, _3… */
  const resolveTarget = async (project: string, firstPath: string, reserved: Set<string>, noDialog = false): Promise<string | null> => {
    if (settings.askEachTime && !noDialog) {
      const name = fileNameFromRule(settings.nameRule, { project, firstPath, today: new Date() });
      const path = await save({ defaultPath: `${lastDir.current ?? outDir}/${name}`, filters: [{ name: t("filter.mp4"), extensions: ["mp4"] }] });
      if (!path) return null;
      lastDir.current = path.slice(0, path.lastIndexOf("/"));
      localStorage.setItem("lastDir", lastDir.current);
      return path;
    }
    if (!outDir) throw new Error(t("error.noOutputDir"));
    await invoke("ensure_dir", { path: outDir });
    const name = fileNameFromRule(settings.nameRule, { project, firstPath, today: new Date() });
    const taken = new Set([...reserved, ...queue.filter((j) => j.status === "queued" || j.status === "running").map((j) => j.project.output.path)]);
    for (;;) {
      const p = uniquePath(outDir, name, (x) => taken.has(x));
      const [exists] = await invoke<boolean[]>("paths_exist", { paths: [p] });
      if (!exists) return p;
      taken.add(p); // 이미 있는 파일은 덮어쓰지 않는다
    }
  };

  const makeProject = (jobClips: E.Clips, path: string): Project => {
    if (jobClips.some((c) => c.path === path)) throw new Error(t("error.sameAsSource"));
    if (queue.some((j) => (j.status === "queued" || j.status === "running") && j.project.output.path === path))
      throw new Error(t("error.alreadyQueued"));
    return E.toProject(withColor(jobClips), E.toMusicRefs(music, loudness), E.resolveOutput(settings, jobClips, path));
  };

  // ───────── 인코딩 속도 제안 ─────────
  const [speedAsk, setSpeedAsk] = useState<{ plan: Plan; where: string; resolve: (o: SpeedOption | null) => void } | null>(null);
  const measurer: Measure = {
    speed: (runs) => invoke<number>("measure_speed", { runs, warmup: PROBE_WARMUP }),
    writeSpeed: (dir) => invoke<number>("write_speed", { dir }),
    freeSpace: (dir) => invoke<number | null>("free_space", { dir }),
  };
  /**
   * 큐에 넣기 전: 방식마다 예상 시간을 계산해 가장 빠른 것을 고른다.
   * 속도값은 같은 조건으로 끝난 작업의 실제 속도 → 기기 프로필 + 원본의 짧은 확인(2~3초) → 직접 측정(10~20초) 순.
   * 화질이 같은 방법은 바로 쓰고, 화면이 달라지는 방법이 눈에 띄게 빠르면 물어본다. 취소하면 null.
   */
  /** 지금 ffmpeg로 잰 기기 프로필 (환경 점검 전이거나 ffmpeg가 바뀌었으면 없음) */
  const currentProfile = (now: number) => {
    const toolId = check ? `${check.ffmpegPath}|${check.ffmpegVersion ?? ""}` : null;
    return profile && toolId && profileValid(profile, toolId, now) ? profile : null;
  };
  const chooseSpeed = async (
    project: Project,
    noAsk = false,
    /** 단계 알림·취소 (큐에 넣는 중 진행 표시) */
    ctl: EP.EnqueueCtl = EP.NO_CTL,
  ): Promise<SpeedChoice> => {
    const o = project.output;
    if (o.codec !== "hevc_videotoolbox" && o.codec !== "h264_videotoolbox") return { option: null, note: "" };
    const now = Date.now();
    const key = cacheKey(project);
    const book = load<SpeedBook>("speedBook", {});
    const reprobe = load<Record<string, boolean>>("speedReprobe", {});
    const speeds: SpeedSet = freshEntries(book[key], now);
    const busy = runner.queue.some((j) => j.status === "running");
    const dur = projectDuration(project);
    const splittable = canSplit(o) && dur >= 60;
    const prof = o.codec === "hevc_videotoolbox" ? currentProfile(now) : null;
    let why = "";
    const source = speedSource({ busy, reprobe: !!reprobe[key], hasProfile: !!prof, known: speeds, splittable, duration: dur });
    // 측정은 하나씩만 돈다: 다른 측정(앱 시작 때의 기기 성능 측정 등)이 돌고 있으면 기다리는 중임을 먼저 알린다.
    // first: 차례가 오면 시작할 단계 (없으면 work가 직접 알린다). 취소됐으면 차례가 와도 바로 놓는다
    const measured = <T,>(first: (Partial<EP.Step> & { id: EP.StepId }) | null, work: () => Promise<T>) => {
      if (runner.isMeasuring) ctl.step({ id: "waitMeasure", bench: benchRunning.current });
      return EP.unlessCancelled(
        ctl,
        runner.whileMeasuring(async () => {
          if (ctl.cancelled) throw new EP.Cancelled();
          if (first) ctl.step(first);
          return work();
        }),
      );
    };
    try {
      if (source === "probe") {
        // 직접 잰다: 프로필이 없거나, 지난번 예상이 실제와 많이 달랐거나, 나눠 인코딩의 실제 값이 없는 긴 작업일 때
        const counts = splittable ? [prof ? Math.max(2, suggestedSplit(prof)) : 2] : [];
        ctl.plan([{ id: "probeSingle", len: PROBE_LEN }, ...counts.map((n) => ({ id: "probeSplit" as const, n, len: PROBE_LEN })), ...(counts.length ? [{ id: "writeCheck" as const }] : [])]);
        const got = await measured(null, () =>
          measure(project, measurer, now, counts, (n, len) => ctl.step(n === 1 ? { id: "probeSingle", len } : { id: "probeSplit", n, len })),
        );
        // 취소로 멈춘 측정 값은 기억하지 않는다
        if (ctl.cancelled) throw new EP.Cancelled();
        Object.assign(speeds, mergeProbe(speeds, got));
        localStorage.setItem("speedBook", JSON.stringify({ ...book, [key]: mergeProbe(freshEntries(book[key], now), got) }));
        const { [key]: _done, ...rest } = reprobe;
        localStorage.setItem("speedReprobe", JSON.stringify(rest));
        why = t("speed.why.probe");
      } else if (source === "model" && prof) {
        // 기기 프로필로 계산. 인코딩이 돌고 있지 않으면 이 원본의 디코딩·읽기 속도를 짧게 확인해 반영한다
        const cond: Parameters<typeof modelSpeeds>[1] = { outPx: o.width * o.height * fpsOf(o) };
        const at = probeAt(project, 0.5, 4);
        const dp = !busy && at !== null ? decodeProbeArgs(project, at, 4) : null;
        if (dp) {
          ctl.plan([{ id: "decodeCheck", len: 4 }, ...(splittable ? [{ id: "readCheck" as const }, { id: "writeCheck" as const }] : [])]);
          await measured({ id: "decodeCheck", len: 4 }, async () => {
            cond.decode = await measurer.speed([dp.args]).catch(() => undefined);
            if (splittable) {
              ctl.step({ id: "readCheck" });
              const rs = await invoke<{ mbps: number; size: number }>("read_speed", { path: dp.path, streams: 2 }).catch(() => null);
              const mbPerSec = rs ? rs.size / 1e6 / Math.max(1, dp.duration) : 0;
              if (rs && mbPerSec > 0 && Number.isFinite(rs.mbps)) cond.readCap = (n) => (n >= 2 ? rs.mbps / mbPerSec : undefined);
            }
          });
          if (ctl.cancelled) throw new EP.Cancelled();
        }
        const model = modelSpeeds(prof, cond);
        for (const [n, v] of Object.entries(model)) if (!speeds[Number(n)] && (Number(n) === 1 || splittable)) speeds[Number(n)] = { speed: v, at: now, from: "model" };
        why = dp ? t("speed.why.profileProbe") : t("speed.why.profile");
      } else if (speeds[1]) why = t("speed.why.history");
    } catch (e) {
      // 취소: 측정을 멈춰 생긴 오류도 취소로 본다 (한 번에 인코딩으로 넣지 않는다)
      if (e instanceof EP.Cancelled || ctl.cancelled) throw new EP.Cancelled();
      if (!speeds[1]) return { option: null, note: t("speed.probeFailed", { error: String(e instanceof Error ? e.message : e).slice(0, 80) }) };
    }
    if (!speeds[1]) return { option: null, note: busy ? t("speed.busyNoRecord") : "" };
    const needJoin = Object.entries(speeds).some(([n, e]) => Number(n) >= 2 && !e.inclJoin);
    if (needJoin) ctl.step({ id: "writeCheck" });
    const write = needJoin ? await measurer.writeSpeed(dirOf(o.path)).catch(() => undefined) : undefined;
    if (ctl.cancelled) throw new EP.Cancelled();
    const freeTemp = await invoke<number | null>("free_space", { dir: await invoke<string>("temp_dir") }).catch(() => null);
    const analysis = learnedSpeed(queue).analysis;
    const plan = makePlan(project, speeds, analysis, freeTemp, write);
    const best = plan.options.find((x) => x.id === plan.best)!;
    const single = plan.options[0];
    let pick: SpeedOption | null = best;
    if (plan.ask && !noAsk) {
      const src = project.clips[0].path.startsWith("/Volumes/") ? project.clips[0].path.split("/")[2] : t("speed.internalDisk");
      const mac = prof ? t("speed.whereMac", { dec: prof.dec[0].toFixed(1), enc: Math.max(...prof.enc).toFixed(1) }) : "";
      const where = t("speed.where", { src, dir: dirOf(o.path), why, mac });
      setNotice(null);
      ctl.step({ id: "choose" });
      pick = await new Promise<SpeedOption | null>((resolve) => setSpeedAsk({ plan, where, resolve }));
      setSpeedAsk(null);
      if (!pick) return null;
    }
    const auto = !!o.autoQuality && !(pick.id === "fixed" || pick.id === "fixed-parallel");
    const encodeSec = pick.estSec - (auto ? analysis : 0);
    const speed = dur / Math.max(1, encodeSec);
    const pct = Math.round((1 - pick.estSec / single.estSec) * 100);
    const note =
      pick.id === "single" ? "" : pick.id === "parallel" ? t("speed.parallelNote", { split: plan.split, why, pct }) : t("speed.otherNote", { label: pick.label, pct });
    return { option: pick, speed, key, note, plan, why };
  };
  smokeLive.current = { chooseSpeed, makeProject, queue, profileOk: () => !!currentProfile(Date.now()) };

  // ───────── 큐에 추가 ─────────
  /** 큐에 넣는 과정의 진행 (측정이 길면 10~40초): 단계·경과·진행률을 보여 주고 끝나면 결과를 잠깐 남긴다 */
  const [enq, setEnq] = useState<EP.EnqueueProgress | null>(null);
  // 새 릴리스 확인·설치 (인코딩 중이거나 큐에 넣는 중이면 설치를 미룬다)
  const updateBusy = queueBusy || enq?.status === "running" || enq?.status === "cancelling";
  const updater = useUpdater(updateBusy);
  const enqRef = useRef(enq);
  enqRef.current = enq;
  /** 지금 큐에 넣는 중인 실행 (있으면 ⌘E를 다시 받지 않는다) */
  const enqueueing = useRef<{ cancelled: boolean; abort: () => void } | null>(null);
  useEffect(() => {
    const un = listen<{ run: number; t: number }>("speed-progress", (e) => {
      if (e.payload.run !== 0) return;
      setEnq((p) => (p && (p.status === "running" || p.status === "cancelling") ? EP.tick(p, e.payload.t) : p));
    });
    return () => void un.then((f) => f());
  }, []);
  // 끝난 결과(추가함/취소함)는 잠깐 보여 주고 접는다
  useEffect(() => {
    if (!enq || enq.status === "running" || enq.status === "cancelling") return;
    const timer = setTimeout(() => setEnq((p) => (p === enq ? null : p)), 8000);
    return () => clearTimeout(timer);
  }, [enq]);

  /**
   * 큐에 추가: 결과 방식에 따라 타임라인 전체를 1편으로, 또는 클립마다 1편씩.
   * agent(MCP)면 창을 하나도 띄우지 않고(저장 창·속도 선택·확인) 같은 화질의 가장 빠른 방법을 쓰며, 실패 이유를 agent.error로 돌려준다
   */
  const enqueue = async (agent?: AgentRun): Promise<EnqueueResult> => {
    if (enqueueing.current) {
      if (agent) agent.error = "Dadumi is already adding to the queue. Try again when it finishes.";
      else setNotice(t("notice.alreadyEnqueueing"));
      return "none";
    }
    let abort!: (e: Error) => void;
    const aborted = new Promise<never>((_, reject) => (abort = reject));
    aborted.catch(() => undefined);
    const run = { cancelled: false, abort: () => abort(new EP.Cancelled()) };
    enqueueing.current = run;
    setNotice(null);
    setEnq(null);
    const ctl: EP.EnqueueCtl = {
      get cancelled() {
        return run.cancelled;
      },
      aborted,
      step(s) {
        if (run.cancelled) throw new EP.Cancelled();
        const now = Date.now();
        setEnq((p) => EP.start(p && (p.status === "running" || p.status === "cancelling") ? p : EP.begin(now), s, now));
      },
      plan(steps) {
        setEnq((p) => (p ? EP.plan(p, steps) : p));
      },
    };
    try {
      const r = await (mode === "each" ? enqueueEach(ctl, agent) : enqueueJoin(ctl, agent));
      // none: 시작하기 전에 그만둠 (저장 창 취소 등) / failed: 오류는 위 배너에 보인다
      setEnq((p) => (p && r === "done" ? EP.finish(p, "done", Date.now()) : r === "cancelled" && p ? EP.finish(p, "cancelled", Date.now()) : null));
      return r;
    } catch (e) {
      if (!(e instanceof EP.Cancelled)) throw e;
      setEnq((p) => (p ? EP.finish(p, "cancelled", Date.now()) : null));
      setNotice(t("notice.notQueued"));
      return "cancelled";
    } finally {
      enqueueing.current = null;
    }
  };

  /** 큐에 넣는 중 취소: 측정 중이면 그 ffmpeg를 바로 멈추고, 기다리는 중이면 차례가 와도 재지 않는다 */
  const cancelEnqueue = () => {
    const run = enqueueing.current;
    const p = enqRef.current;
    if (!run || run.cancelled || !p || !EP.cancellable(p)) return;
    run.cancelled = true;
    run.abort();
    const c = EP.current(p);
    // 측정은 하나씩만 도므로, 이 단계에서 도는 측정(speed-probe)은 이 작업의 것이다
    if (c && EP.KILLABLE.has(c.id)) void invoke("cancel_render", { jobId: "speed-probe" }).catch(() => undefined);
    setEnq((x) => (x && x.status === "running" ? { ...x, status: "cancelling" } : x));
  };

  const enqueueJoin = async (ctl: EP.EnqueueCtl, agent?: AgentRun): Promise<EnqueueResult> => {
    if (!clips.length || issues.errors.length) return notReady(agent);
    try {
      ctl.step({ id: "target" });
      const path = await resolveTarget(projectLabel, clips[0].path, new Set(), !!agent);
      if (!path) return "none";
      const project = makeProject(clips, path);
      const choice = await chooseSpeed(project, !!agent, ctl);
      if (!choice) {
        setNotice(t("notice.notQueued"));
        return "cancelled";
      }
      ctl.step({ id: "add" });
      await runner.add(
        choice.option ? applyOption(project, choice.option) : project,
        projectLabel ? `${projectLabel} → ${E.basename(path)}` : E.basename(path),
        choice.speed,
        choice.key,
        { kind: "join", project: projectLabel },
      );
      setNotice(t("notice.queued", { file: E.basename(path), note: choice.note, hint: runner.isPaused ? t("notice.pressStart") : "" }));
      setError(null);
      return "done";
    } catch (e) {
      if (e instanceof EP.Cancelled) throw e;
      const msg = String(e instanceof Error ? e.message : e);
      setError(msg);
      if (agent) agent.error = msg;
      return "failed";
    }
  };

  /** 큐에 넣을 수 없는 상태 (타임라인이 비었거나 설정·원본 문제): 에이전트에게는 이유를 알린다 */
  const notReady = (agent?: AgentRun): EnqueueResult => {
    if (agent) agent.error = !clips.length ? "The timeline is empty." : issues.errors.join(" ");
    return "none";
  };

  /** 클립(파일 또는 컴파운드)마다 따로 작업: 각 클립의 조각을 같은 음악·설정으로 */
  const enqueueEach = async (ctl: EP.EnqueueCtl, agent?: AgentRun): Promise<EnqueueResult> => {
    const us = units(clips);
    if (us.length < 2 || issues.errors.length) return notReady(agent);
    const ok = agent || (await ask(t("enqueueEach.message", { count: us.length }), {
      title: t("enqueueEach.title"), okLabel: t("enqueueEach.ok"), cancelLabel: t("cancel"),
    }));
    if (!ok) return "none";
    const reserved = new Set<string>();
    let n = 0;
    try {
      ctl.step({ id: "target" });
      // 출력 경로를 먼저 정하고, 속도는 가장 긴 클립으로 한 번만 재서 모든 작업에 같은 방식을 쓴다
      const jobs: { project: Project; path: string; unit: string }[] = [];
      for (const u of us) {
        const part = clips.slice(u.first, u.last + 1);
        const path = await resolveTarget("", part[0].path, reserved, !!agent);
        if (!path) break;
        reserved.add(path);
        jobs.push({ project: makeProject(part, path), path, unit: unitName(clips, u) });
      }
      if (!jobs.length) return "none";
      const longest = jobs.reduce((a, b) => (projectDuration(b.project) > projectDuration(a.project) ? b : a));
      const choice = await chooseSpeed(longest.project, !!agent, ctl);
      if (!choice) {
        setNotice(t("notice.notQueued"));
        return "cancelled";
      }
      ctl.step({ id: "add" });
      const batch = `b${Date.now()}`;
      for (const [i, j] of jobs.entries()) {
        let project = choice.option ? applyOption(j.project, choice.option) : j.project;
        // 음악을 섞을 때는 영상마다 다른 순서로 (모든 영상이 같은 곡으로 시작하지 않게)
        if (project.output.musicShuffle !== undefined) project = { ...project, output: { ...project.output, musicShuffle: jobSeed(project.output.musicShuffle, i) } };
        // 1분 안쪽 짧은 클립은 나눠 봐야 이득이 없다
        if (project.output.parallel && projectDuration(project) < 60) project = { ...project, output: { ...project.output, parallel: undefined } };
        await runner.add(project, E.basename(j.path), choice.speed, cacheKey(project), {
          kind: "each", project: projectLabel, batch, index: i + 1, count: jobs.length, unit: j.unit,
        });
        n++;
      }
      setNotice(t("notice.queuedMany", { count: n, note: choice.note, hint: runner.isPaused ? t("notice.pressStart") : "" }));
      setError(null);
      return "done";
    } catch (e) {
      if (e instanceof EP.Cancelled) throw e;
      const msg = String(e instanceof Error ? e.message : e);
      setError(t("error.stoppedAfter", { count: n, error: msg }));
      if (agent) agent.error = n ? `Stopped after adding ${n} job(s): ${msg}` : msg;
      return n ? "done" : "failed";
    }
  };

  // ───────── AI 에이전트 (MCP) ─────────
  /**
   * 에이전트의 도구 호출 하나를 처리한다 (도구 목록과 설명: src-tauri/src/mcp.rs).
   * 메뉴 명령처럼 매 렌더마다 바꿔 늘 지금 상태로 처리한다. 화면에서 하는 것과 같은 길을 쓰되 창은 띄우지 않는다
   */
  const mcpRef = useRef<(tool: string, args: M.Args) => Promise<unknown>>(async () => undefined);
  mcpRef.current = async (tool, args) => {
    const summary = () => M.queueSummary(runner.queue, runner.isPaused, Date.now());
    const jobArg = () => {
      const id = M.optString(args, "id");
      if (!id) throw new M.McpError("id is required.");
      const j = runner.queue.find((x) => x.id === id);
      if (!j) throw new M.McpError(`No job with id ${id}.`);
      return j;
    };
    switch (tool) {
      case "get_status":
        return {
          app: { name: "Dadumi", version: await getVersion() },
          project: {
            name: projectLabel || null,
            file: projectPath,
            unsaved: dirty,
            mode,
            clips: clips.length,
            music: music.length,
            lengthSec: Math.round(videoTotal * 10) / 10,
            problems: issues.errors,
            warnings: issues.warnings,
            missingFiles: [...missing],
            readingFiles: busy,
          },
          encoding: { ...summary(), adding: !!enqueueing.current },
          message: { error, notice },
        };
      case "get_project":
        return { file: projectPath, unsaved: dirty, project: JSON.parse(currentJson) };
      case "set_project": {
        // 빠진 칸은 지금 값을 그대로 둔다 (설정은 준 키만 바꾼다)
        const raw = M.optObject(args, "project");
        if (!raw) throw new M.McpError("project is required.");
        const { doc, failed } = await readDoc(JSON.stringify({ app: "Dadumi", version: 1, ...raw }));
        const has = (k: string) => raw[k] !== undefined;
        const next = { clips: has("clips") ? doc.clips : clips, music: has("music") ? doc.music : music };
        seedColors(doc);
        editDoc(() => next);
        const patched = M.optObject(raw, "settings");
        if (patched) setSettings((st) => M.patchSettings(st, patched).settings);
        if (has("mode")) setOutputMode(doc.mode);
        if (has("name")) setProjectName(doc.name);
        setError(failed.length ? t("project.skipped", { files: failed.map(E.basename).join(", ") }) : null);
        return {
          file: projectPath,
          clips: next.clips.length,
          music: next.music.length,
          lengthSec: Math.round(E.timeline(next.clips).total * 10) / 10,
          skipped: failed,
          ...(patched ? { rejectedSettings: M.patchSettings(settings, patched).rejected } : {}),
        };
      }
      case "open_project": {
        const p = M.absPath(args, "path");
        // 화면의 "그래도 열까요?" 대신: 저장하지 않은 변경이 있으면 버려도 된다고 할 때만 연다
        if (dirty && (clips.length || projectPath) && !M.optBool(args, "discard_unsaved"))
          throw new M.McpError("The current project has unsaved changes. Save them with save_project, or pass discard_unsaved: true.");
        const r = await openPath(p, true);
        return { file: p, skipped: r?.failed ?? [] };
      }
      case "add_files": {
        const paths = M.absPaths(args, "paths");
        const already = paths.filter((p) => VIDEO_EXT.test(p) && clips.some((c) => c.path === p));
        const r = await addPaths(paths.filter((p) => !already.includes(p)));
        return {
          added: r.added,
          alreadyOnTimeline: already,
          failed: r.failed,
          ignored: r.ignored.map((file) => ({ file, reason: "Not a video or audio file Dadumi can use." })),
        };
      }
      case "save_project": {
        const given = M.optAbsPath(args, "path");
        const p = given ? withProjectExt(given) : projectPath;
        if (!p) throw new M.McpError("This project has never been saved. Pass a path.");
        await writeProjectTo(p);
        return { file: p };
      }
      case "update_settings": {
        const patch = M.optObject(args, "settings") ?? {};
        const name = M.optString(args, "name");
        const m = args.mode;
        if (m !== undefined && m !== "join" && m !== "each") throw new M.McpError('mode must be "join" or "each".');
        const r = M.patchSettings(settings, patch);
        setSettings(r.settings);
        if (name !== undefined) setProjectName(name);
        if (m) setOutputMode(m);
        return { settings: r.settings, rejected: r.rejected, name: name ?? (projectLabel || null), mode: m ?? outputMode };
      }
      case "enqueue": {
        const before = new Set(runner.queue.map((j) => j.id));
        const agent: AgentRun = {};
        const r = await enqueue(agent);
        if (r === "cancelled") throw new M.McpError("Adding to the queue was cancelled in the app.");
        if (r !== "done") throw new M.McpError(agent.error || "Nothing was added to the queue.");
        const added = M.queueView(runner.queue, runner.isPaused, Date.now()).jobs.filter((j) => !before.has(j.id));
        return { added, paused: runner.isPaused, ...(agent.error ? { warning: agent.error } : {}) };
      }
      case "get_queue":
        return M.queueView(runner.queue, runner.isPaused, Date.now());
      case "start_encoding":
        if (!runner.queue.some((j) => j.status === "queued" || j.status === "running"))
          throw new M.McpError("Nothing is waiting in the queue. Use enqueue first.");
        await runner.setPaused(false);
        return summary();
      case "pause_encoding":
        await runner.setPaused(true);
        return summary();
      case "cancel_job": {
        const id = M.optString(args, "id");
        if (!id) throw new M.McpError("id is required.");
        const j = runner.queue.find((x) => x.id === id);
        if (!j) throw new M.McpError(`No job with id ${id}.`);
        if (j.status !== "queued" && j.status !== "running") throw new M.McpError(`That job is already ${j.status}.`);
        await runner.cancel(id);
        return summary();
      }
      case "retry_job": {
        const j = jobArg();
        if (j.status !== "failed" && j.status !== "cancelled") throw new M.McpError(`Only failed or cancelled jobs can be retried; that job is ${j.status}.`);
        await runner.retry(j.id);
        return summary();
      }
      case "remove_job": {
        const j = jobArg();
        if (j.status === "running") throw new M.McpError("That job is running. Cancel it with cancel_job first.");
        await runner.remove(j.id);
        return summary();
      }
      case "clear_finished":
        await runner.clearFinished();
        return summary();
      case "get_frame": {
        // 타임라인 시각 → 그 조각의 원본 파일·원본 시각. 시각이 없으면 지금 재생 위치
        const { blocks, total } = E.timeline(clips);
        if (!blocks.length) throw new M.McpError("The timeline is empty.");
        const tl = args.time;
        if (tl !== undefined && (typeof tl !== "number" || !Number.isFinite(tl) || tl < 0)) throw new M.McpError("time must be a number of seconds (0 or more).");
        let clipId: string;
        let source: number;
        let at: number | null = null;
        if (typeof tl === "number") {
          at = Math.min(tl, total);
          const b = blocks[blockAt(blocks, at)];
          clipId = b.clipId;
          source = Math.min(b.end - 0.001, b.start + (at - b.offset));
        } else {
          const cur = editor.current?.current();
          if (!cur) throw new M.McpError("The playhead isn't on the timeline. Pass time.");
          ({ clipId, source } = cur);
        }
        const c = clips.find((x) => x.id === clipId)!;
        // 인코딩할 때와 같은 색 보정 (자동 보정만 그림에 넣을 수 있다)
        let filter = "";
        let color = "none";
        if (!M.optBool(args, "original") && c.colorStyle !== "none") {
          if (settings.color === "auto") {
            const st = statsFor(c);
            const f = st ? styleFilter(st, settings.colorStrength ?? 0.7, c.colorStyle ?? settings.colorStyle ?? "auto") : null;
            if (f) { filter = f; color = "auto"; }
            else if (!st) color = "not analyzed yet (shown without correction)";
          } else if (settings.color === "lut") color = "LUT (not shown in frames)";
        }
        const file = await invoke<string>("render_frame", { path: c.path, time: source, filter, name: `mcp-${Date.now()}` });
        return { _imageFile: file, ...(at !== null ? { timelineSec: Math.round(at * 100) / 100 } : {}), clip: c.name, sourceSec: Math.round(source * 100) / 100, color };
      }
      case "list_presets":
        return presets.map((p) => ({ name: p.name, music: p.music.map((m) => m.name), settings: p.settings }));
      case "apply_preset": {
        const name = M.optString(args, "name");
        const p = presets.find((x) => x.name === name);
        if (!p) throw new M.McpError(`No preset named ${name}. See list_presets.`);
        setSettings(E.sanitizeSettings(p.settings));
        setMusic(p.music);
        return { settings: E.sanitizeSettings(p.settings), music: p.music.map((m) => m.name) };
      }
      case "save_preset": {
        const name = M.optString(args, "name");
        if (!name) throw new M.McpError("name is required.");
        setPresets((l) => savePreset(l, { name, settings, music }));
        setNotice(t("notice.presetSaved", { name: name.trim() }));
        return { name: name.trim(), music: music.map((m) => m.name) };
      }
    }
    throw new M.McpError(`Unknown tool: ${tool}`);
  };
  /** MCP 에이전트가 최근에 한 일 (창에 "AI 에이전트 조작 중" 표시). busy: 처리 중인 호출 수 */
  const [agent, setAgent] = useState<{ tool: string; busy: number } | null>(null);
  /**
   * 도구가 바꾼 상태(설정·프리셋·클립 …)가 렌더될 때까지 기다린다. 그래야 곧이어 오는 다음 호출이 바뀐 상태로
   * 처리된다 (그냥 답하면 렌더 전에 다음 호출이 와서 예전 값을 읽을 수 있다). 값을 하나 올려 렌더를 일으키고,
   * 그 렌더가 끝난 뒤 도는 effect에서 기다리는 쪽을 깨운다 (도구의 변경은 같은 렌더에 함께 들어간다)
   */
  const [, bumpMcp] = useState(0);
  const commitWaiters = useRef<(() => void)[]>([]);
  useEffect(() => {
    const w = commitWaiters.current;
    if (!w.length) return;
    commitWaiters.current = [];
    for (const f of w) f();
  });
  const afterCommit = () =>
    new Promise<void>((resolve) => {
      commitWaiters.current.push(resolve);
      bumpMcp((n) => n + 1);
    });
  const afterCommitRef = useRef(afterCommit);
  afterCommitRef.current = afterCommit;
  useEffect(() => {
    // 처리 중인 호출이 없으면 30초 뒤 표시를 끈다
    if (!agent || agent.busy) return;
    const tm = setTimeout(() => setAgent((a) => (a === agent ? null : a)), 30_000);
    return () => clearTimeout(tm);
  }, [agent]);
  useEffect(() => {
    const un = listen<M.McpCall>("mcp-call", async (e) => {
      const { id, tool, args } = e.payload;
      setAgent((a) => ({ tool, busy: (a?.busy ?? 0) + 1 }));
      try {
        // 막 켜진 앱이면 지난 상태 복원(자동 보관·받은 파일)이 끝난 뒤에 처리한다
        for (let i = 0; i < 100 && !restored.current; i++) await new Promise((r) => setTimeout(r, 100));
        const value = await mcpRef.current(tool, args ?? {});
        await afterCommitRef.current();
        await invoke("mcp_reply", { id, ok: true, value: value ?? null });
      } catch (err) {
        await invoke("mcp_reply", { id, ok: false, error: String(err instanceof Error ? err.message : err) });
      } finally {
        setAgent((a) => (a ? { ...a, busy: Math.max(0, a.busy - 1) } : a));
      }
    });
    void un.then(() => invoke("mcp_ready"));
    return () => void un.then((f) => f());
  }, []);

  // ───────── 완료 알림 ─────────
  const prevStatus = useRef(new Map<string, string>());
  useEffect(() => {
    const prev = prevStatus.current;
    const changed = queue.filter((j) => prev.has(j.id) && prev.get(j.id) === "running" && (j.status === "done" || j.status === "failed"));
    prevStatus.current = new Map(queue.map((j) => [j.id, j.status]));
    if (!changed.length) return;
    // 끝난 작업의 실제 처리 속도를 조건별로 기억한다. 예상과 많이 달랐으면 다음에 직접 다시 잰다
    let book = load<SpeedBook>("speedBook", {});
    const reprobe = load<Record<string, boolean>>("speedReprobe", {});
    for (const j of changed) {
      if (j.status !== "done" || !j.speedKey || !j.encodeStartedAt || !j.finishedAt) continue;
      const actual = projectDuration(j.project) / Math.max(0.5, (j.finishedAt - j.encodeStartedAt) / 1000);
      book = learn(book, j.speedKey, j.project.output.parallel ?? 1, actual, j.finishedAt);
      if (needsReprobe(j.expectedSpeed, actual)) reprobe[j.speedKey] = true;
    }
    localStorage.setItem("speedBook", JSON.stringify(book));
    localStorage.setItem("speedReprobe", JSON.stringify(reprobe));
    const tt = i18n.getFixedT(null, "app");
    void (async () => {
      let granted = await isPermissionGranted();
      if (!granted) granted = (await requestPermission()) === "granted";
      if (!granted) return;
      for (const j of changed)
        sendNotification({ title: j.status === "done" ? tt("notify.done") : tt("notify.failed"), body: j.status === "done" ? j.name : `${j.name}: ${(j.error ?? "").slice(0, 80)}` });
      if (!queue.some((j) => j.status === "queued" || j.status === "running"))
        sendNotification({ title: "Dadumi", body: tt("notify.allDone") });
    })().catch(() => undefined);
  }, [queue]);

  return (
    <div className="root">
    <ProjectBar
      name={isUntitled(projectName) ? t("untitled") : projectName}
      path={projectPath}
      dirty={dirty}
      autosaved={autosaved}
      canUndo={H.canUndo(hist)}
      canRedo={H.canRedo(hist)}
      recent={recent}
      agentTool={agent?.tool ?? null}
      onRename={setProjectName}
      onNew={() => void newProject()}
      onOpen={() => void openProject()}
      onOpenPath={(p) => void openProject(p)}
      onSave={() => void saveProject()}
      onUndo={doUndo}
      onRedo={doRedo}
    />
    <div className="app">
      <div className="left">
        <ClipList
          clips={clips}
          colorInfo={colorInfo}
          colorMode={settings.color}
          outputMode={outputMode}
          perClip={mode === "each"}
          onOutputMode={setOutputMode}
          onClipStyle={(id, st) => setClips((cs) => E.setClipStyle(cs, id, st))}
          busy={busy}
          onFocus={focusClip}
          onAdd={() => pick("video")}
          onRemove={(key) => setClips((cs) => removeUnit(cs, key))}
          onMove={(key, d) => setClips((cs) => moveUnit(cs, key, d))}
          onReset={(id) => setClips((cs) => E.clearSegments(cs, id))}
          onClearAll={() => setClips(() => [])}
          missing={missing}
          onRelink={(id) => void relink(id)}
        />
        <MusicPanel
          music={music}
          missing={missing}
          videoTotal={videoTotal}
          busy={busy}
          onAdd={() => pick("audio")}
          onRemove={(id) => setMusic((m) => E.removeMusic(m, id))}
          onMove={(id, d) => setMusic((m) => E.moveMusic(m, id, d))}
          repeat={settings.musicRepeat ?? true}
          onRepeatChange={(v) => setSettings((st) => ({ ...st, musicRepeat: v }))}
          shuffle={settings.musicShuffle ?? false}
          seed={settings.musicSeed ?? 1}
          onShuffleChange={(v) => setSettings((st) => ({ ...st, musicShuffle: v, ...(v && !st.musicShuffle ? { musicSeed: reshuffleSeed(st.musicSeed ?? 1, playOrder(music.map((m) => m.duration), videoTotal, st.musicRepeat ?? true, firstSong(music))) } : {}) }))}
          onReshuffle={() => setSettings((st) => ({ ...st, musicSeed: reshuffleSeed(st.musicSeed ?? 1, playOrder(music.map((m) => m.duration), videoTotal, st.musicRepeat ?? true, firstSong(music))) }))}
          onFirst={(id) => setMusic((m) => E.setFirstMusic(m, id))}
          fadeOut={settings.musicFadeOutSec}
          audio={{ originalAudio: settings.originalAudio ?? "drop", originalVolume: settings.originalVolume ?? 1, musicVolume: settings.musicVolume ?? 1, musicNormalize: settings.musicNormalize ?? false }}
          loudness={loudness}
          onAudioChange={(a) => setSettings((st) => ({ ...st, ...a }))}
          peaksReady={music.filter((m) => !peaks[m.path] && !missing.has(m.path)).length}
          peaks={peaks}
          editorPlaying={editorPlaying}
          onListPlay={() => editor.current?.pause()}
        />
      </div>
      <main className="center">
        {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
        <Editor
          ref={editor}
          clips={clips}
          previewFilters={previewFilters}
          colorMode={settings.color}
          onCompareColor={openCompare}
          music={music}
          musicRepeat={settings.musicRepeat ?? true}
          musicSeed={settings.musicShuffle ? settings.musicSeed ?? 1 : undefined}
          musicFadeIn={settings.musicFadeInSec ?? 0}
          musicFadeOut={settings.musicFadeOutSec}
          peaks={peaks}
          thumbs={thumbs}
          proxies={proxies}
          proxyProgress={proxyProg}
          keepOriginal={(settings.originalAudio ?? "drop") === "keep"}
          audioMix={previewMix}
          missing={missing}
          seek={editorSeek}
          onSplit={(t) => setClips((cs) => splitAt(cs, t))}
          onDeletePieces={(keys) => setClips((cs) => deletePieces(cs, keys))}
          onMergePieces={(keys) => void makeCompoundFrom(keys)}
          onMergeAll={compoundEverything}
          canMergeAll={canCompoundAll(clips)}
          onCutRange={(a, b) => setClips((cs) => removeRange(cs, a, b))}
          onTrim={(key, st, en) => setClips((cs) => trimPiece(cs, key, st, en))}
          onPlayingChange={setEditorPlaying}
        />
      </main>
      <div className="right">
        <div className="rtabs" role="tablist">
          <button role="tab" aria-selected={rightTab === "settings"} className={rightTab === "settings" ? "on" : ""} onClick={() => setRightTab("settings")}>{t("tabs.settings")}</button>
          <button role="tab" aria-selected={rightTab === "queue"} className={rightTab === "queue" ? "on" : ""} onClick={() => setRightTab("queue")}>
            {t("tabs.queue")}
            {paused && waitingJobs > 0 ? (
              <span className="badge wait" title={t("tabs.waitingTitle")}>{t("tabs.waiting", { count: waitingJobs })}</span>
            ) : (
              activeJobs > 0 && <span className="badge">{activeJobs}</span>
            )}
          </button>
        </div>
        <div className="rbody">
          {rightTab === "settings" ? (
            <OutputPanel
              s={settings}
              onChange={setSettings}
              outDir={outDir}
              namePreview={namePreview}
              onPickDir={() => void pickOutputDir()}
              onPickLut={() => void pickLut()}
              onCompareColor={openCompare}
              presets={presets}
              tool={tool}
              caps={caps}
              onOpenCheck={() => void runCheck(true)}
              sysSummary={rec?.summary ?? null}
              onApplyRecommend={() => rec && setSettings((st) => ({ ...st, ...rec.settings }))}
              onSavePreset={(name) => { setPresets((l) => savePreset(l, { name, settings, music })); setNotice(t("notice.presetSaved", { name: name.trim() })); }}
              onLoadPreset={(name) => {
                const p = presets.find((x) => x.name === name);
                if (p) { setSettings(E.sanitizeSettings(p.settings)); setMusic(p.music); }
              }}
              onDeletePreset={(name) => setPresets((l) => deletePreset(l, name))}
            />
          ) : (
            <QueuePanel runner={runner} queue={queue} paused={paused} />
          )}
        </div>
        <EnqueueBar
          tab={rightTab}
          canEnqueue={clips.length > 0 && issues.errors.length === 0}
          askEachTime={settings.askEachTime}
          fileCount={units(clips).length}
          issues={issues}
          notice={notice}
          queue={queue}
          paused={paused}
          mode={mode}
          progress={enq}
          bench={benchStep && benchAt ? { label: benchStep, ...benchAt } : null}
          colorBusy={!!analyzing}
          onEnqueue={() => void enqueue()}
          onCancel={cancelEnqueue}
          onCloseProgress={() => setEnq((p) => (p && p.status !== "running" && p.status !== "cancelling" ? null : p))}
          onShowQueue={() => setRightTab("queue")}
          onTogglePause={togglePause}
          onClearFinished={() => void runner.clearFinished()}
        />
      </div>
    </div>
    {checkOpen && (
      <SelfCheck
        report={check}
        running={checkRunning}
        askEachTime={settings.askEachTime}
        notification={notifyOk}
        modeProblem={problem}
        perf={{ step: benchStep, text: profile ? describeProfile(profile) : null, split: profile ? suggestedSplit(profile) : null }}
        onRerun={() => void runCheck(true)}
        onApplyRecommend={() => rec && setSettings((st) => ({ ...st, ...rec.settings }))}
        onClose={() => setCheckOpen(false)}
      />
    )}
    {crash && <CrashNotice info={crash} onExport={() => void exportDiagnostics()} onClose={() => setCrash(null)} />}
    {updater.notice && updater.state.kind === "idle" && (
      <UpdateNotice version={updater.notice} onOpen={updater.checkNow} onClose={updater.dismissNotice} />
    )}
    {updater.state.kind !== "idle" && (
      <UpdateDialog
        state={updater.state}
        current={updater.current}
        busy={updateBusy}
        onInstall={updater.install}
        onSkip={updater.skip}
        onOpenPage={() => void openUrl(RELEASES_URL)}
        onRetry={updater.checkNow}
        onClose={updater.close}
      />
    )}
    {speedAsk && (
      <SpeedPlanDialog plan={speedAsk.plan} where={speedAsk.where} onPick={(o) => speedAsk.resolve(o)} onCancel={() => speedAsk.resolve(null)} />
    )}
    {compare && (() => {
      const c = clips.find((x) => x.id === compare.clipId);
      const st = c && statsFor(c);
      const u = c && unitOf(clips, c.id);
      if (!c || !st || !u) return null;
      const name = unitName(clips, u);
      return (
        <ColorCompare
          clipName={u.compound ? `${name} (${c.name})` : c.name}
          isCompound={!!u.compound}
          path={c.path}
          time={compare.source}
          stats={st}
          strength={settings.colorStrength ?? 0.7}
          current={settings.color === "none" ? "none" : settings.colorStyle ?? "auto"}
          clipOverride={c.colorStyle}
          perClip={mode === "each"}
          selectionCount={new Set(compare.selection.map((id) => unitOf(clips, id)?.key)).size}
          onClearOverride={() => {
            setClips((cs) => E.setClipStyle(cs, c.id, undefined));
            setNotice(t("notice.followProject", { name }));
            setCompare(null);
          }}
          onPick={(choice, target) => {
            const label = choice === "none" ? t("noCorrection") : COLOR_STYLES.find((x) => x.id === choice)?.label;
            if (target === "selection") {
              const ids = compare.selection;
              setClips((cs) => ids.reduce((acc, id) => E.setClipStyle(acc, id, choice), cs));
              if (choice !== "none" && settings.color !== "auto") setSettings((x) => ({ ...x, color: "auto" }));
              setNotice(t("notice.styleSelection", { count: new Set(ids.map((id) => unitOf(clips, id)?.key)).size, label }));
            } else if (target === "clip") {
              setClips((cs) => E.setClipStyle(cs, c.id, choice));
              if (choice !== "none" && settings.color !== "auto") setSettings((x) => ({ ...x, color: "auto" }));
              setNotice(t("notice.styleClip", { name, label, scope: u.compound ? t("thisCompound") : t("thisFile") }));
            } else {
              setSettings((x) => (choice === "none" ? { ...x, color: "none" } : { ...x, color: "auto", colorStyle: choice }));
              setNotice(t("notice.styleAll", { label }));
            }
            setCompare(null);
          }}
          onClose={() => setCompare(null)}
        />
      );
    })()}
    </div>
  );
}
