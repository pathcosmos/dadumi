import { formatTime, musicTotal, type MusicItem } from "../core/editor";
import { firstSong, layoutMusic } from "../core/musicLayout";
import { MUSIC_TARGET_LUFS, normalizeGainDb } from "../core/buildCommand";
import { cutPreview, seekAt, trackLevels } from "../core/trackPreview";
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { nsT } from "../i18n";
import { useTrackPreview } from "./useTrackPreview";
import { Wave } from "./Wave";

const tf = nsT("output");

export interface AudioSettings {
  /** 원본 영상의 소리: drop(빼기) / keep(유지, 음악이 있으면 섞기) */
  originalAudio: "drop" | "keep";
  originalVolume: number;
  musicVolume: number;
  /** 곡마다 소리 크기를 같게 맞추기 */
  musicNormalize: boolean;
}

/** 음악이 영상과 어떻게 맞춰지는지 한 줄 설명 + 곡마다의 표시 (잘림·안 쓰임) */
export function musicFit(
  music: MusicItem[],
  videoTotal: number,
  repeat: boolean,
  fadeOut: number,
  /** 있으면 무작위 순서 */
  seed?: number,
) {
  const first = firstSong(music);
  const layout = layoutMusic(
    music.map((m) => m.duration),
    videoTotal,
    repeat,
    seed,
    first,
  );
  const total = musicTotal(music);
  const used = new Set(layout.placements.map((p) => p.index));
  const cut = layout.placements.find((p) => p.cut && p.round === 0);
  const rounds = layout.placements.reduce((a, p) => Math.max(a, p.round), 0);
  const marks: Record<number, string> = {};
  music.forEach((_, i) => {
    if (!used.has(i)) marks[i] = tf("fit.unused");
  });
  if (cut) marks[cut.index] = tf("fit.cutAt", { time: formatTime(cut.length) });
  let kind: "none" | "short" | "long" | "repeat" | "exact" = "none";
  let text = "";
  if (!music.length || videoTotal <= 0) kind = "none";
  else if (layout.silence > 0.05) {
    kind = "short";
    text = tf("fit.short", { video: formatTime(videoTotal), gap: formatTime(layout.silence) });
  } else if (rounds > 0) {
    kind = "repeat";
    const how = tf(seed !== undefined ? "fit.repeatHow.shuffle" : first !== undefined ? "fit.repeatHow.afterFirst" : "fit.repeatHow.fromStart");
    const v = { how, count: rounds + 1, video: formatTime(videoTotal), fade: fadeOut };
    text = fadeOut > 0 ? tf("fit.repeatFade", v) : tf("fit.repeatCut", v);
  } else if (total > videoTotal + 0.05) {
    kind = "long";
    const unused = music
      .map((_, i) => i)
      .filter((i) => !used.has(i))
      .map((i) => tf("fit.trackNo", { n: i + 1 }));
    const fade = fadeOut > 0;
    const end = cut
      ? tf(fade ? "fit.longCutFade" : "fit.longCut", { n: cut.index + 1, time: formatTime(cut.length), fade: fadeOut })
      : tf(fade ? "fit.longLastFade" : "fit.longLast", { fade: fadeOut });
    const intro = tf("fit.longIntro", { total: formatTime(total), video: formatTime(videoTotal), gap: formatTime(total - videoTotal) });
    text = unused.length
      ? tf("fit.longJoinUnused", { intro, end, unused: tf("fit.longUnused", { list: unused.join(tf("fit.listSep")) }) })
      : tf("fit.longJoin", { intro, end });
  } else {
    kind = "exact";
    text = fadeOut > 0 ? tf("fit.exactFade", { fade: fadeOut }) : tf("fit.exact");
  }
  // 무작위이거나 시작곡이 있을 때 실제로 나오는 순서 (목록 번호, 길면 앞부분만)
  const SHOW = 12;
  const seq = layout.placements.map((p) => p.index + 1);
  const shown = seq.slice(0, SHOW).join(" → ");
  const order =
    (seed === undefined && first === undefined) || !seq.length
      ? ""
      : seq.length > SHOW
        ? tf("fit.orderMore", { seq: shown, count: seq.length })
        : tf("fit.order", { seq: shown });
  // 영상 끝에서 잘리는 곡 (잘리는 곳 듣기)
  const cutPlay = cutPreview(layout.placements, Math.min(Math.max(0, fadeOut), Math.max(0, videoTotal)));
  return { kind, text, marks, order, cutPlay };
}

/** 미리듣기 위치 표시 (분:초) */
const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export function MusicPanel({
  music, videoTotal, onAdd, onRemove, onMove, busy, missing, repeat, onRepeatChange, fadeOut, audio, onAudioChange, peaksReady, loudness = {},
  shuffle, seed, onShuffleChange, onReshuffle, onFirst, peaks, editorPlaying = false, onListPlay,
}: {
  music: MusicItem[];
  videoTotal: number;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, d: -1 | 1) => void;
  busy: boolean;
  missing: Set<string>;
  repeat: boolean;
  onRepeatChange: (v: boolean) => void;
  /** 음악 페이드아웃(초) — 설명에 쓴다 */
  fadeOut: number;
  audio: AudioSettings;
  onAudioChange: (a: Partial<AudioSettings>) => void;
  /** 파형을 아직 만드는 중인 곡 수 */
  peaksReady?: number;
  /** 곡 경로 → 잰 소리 크기(LUFS) */
  loudness?: Record<string, number>;
  /** 무작위 순서 */
  shuffle: boolean;
  seed: number;
  onShuffleChange: (v: boolean) => void;
  /** 새 순서로 다시 섞기 */
  onReshuffle: () => void;
  /** 시작곡 정하기 (null = 해제) */
  onFirst: (id: string | null) => void;
  /** 곡 파형 (경로 → 곡 전체의 소리 크기): 미리듣기 진행 막대에 그린다 */
  peaks?: Record<string, Uint8Array>;
  /** 가운데 미리보기가 재생 중이면 목록 미리듣기를 멈춘다 */
  editorPlaying?: boolean;
  /** 목록에서 곡을 듣기 시작할 때 (가운데 미리보기를 멈추게) */
  onListPlay?: () => void;
}) {
  const { t } = useTranslation("output");
  const total = musicTotal(music);
  const fit = musicFit(music, videoTotal, repeat, fadeOut, shuffle ? seed : undefined);
  const keep = audio.originalAudio === "keep";
  const norm = audio.musicNormalize;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const measuring = norm ? music.filter((m) => loudness[m.path] === undefined && !missing.has(m.path)).length : 0;
  /** 곡마다: 잰 크기와 맞추려고 더하거나 빼는 양 */
  const loudText = (path: string) => {
    const l = loudness[path];
    if (l === undefined) return missing.has(path) ? null : t("music.measuringOne");
    const g = normalizeGainDb(l);
    return `${l.toFixed(1)} LUFS → ${g === 0 ? t("music.gainSame") : `${g > 0 ? "+" : ""}${g.toFixed(1)}dB`}`;
  };

  // ───────── 곡 미리듣기: 목록에서 한 곡씩 (크기 맞추기를 켰으면 맞춘 크기로) ─────────
  const levels = useMemo(() => {
    const gainDb: Record<string, number> = {};
    if (norm) for (const m of music) gainDb[m.path] = normalizeGainDb(loudness[m.path]);
    const lv = trackLevels(music.map((m) => m.path), gainDb);
    return Object.fromEntries(music.map((m, i) => [m.id, lv[i]]));
  }, [music, norm, loudness]);
  const levelOf = useCallback((id: string) => levels[id] ?? 1, [levels]);
  const pv = useTrackPreview(levelOf);
  const { stop } = pv;
  // 가운데 미리보기를 재생하면 목록 미리듣기는 멈춘다
  useEffect(() => {
    if (editorPlaying) stop();
  }, [editorPlaying, stop]);
  // 듣던 곡을 목록에서 빼면 멈춘다
  const playingId = pv.play?.id;
  useEffect(() => {
    if (playingId && !music.some((m) => m.id === playingId)) stop();
  }, [music, playingId, stop]);
  const listen = (m: MusicItem, cut?: boolean) => {
    const on = pv.play?.id === m.id && pv.play.mode === (cut ? "cut" : "full");
    if (on) return stop();
    onListPlay?.();
    pv.start(m, cut && fit.cutPlay ? { cut: fit.cutPlay } : {});
  };
  return (
    <section className="music">
      <div className="panel-head">
        <b>{t("music.title")}</b>
        <span className="mono dim small">{music.length ? t("music.total", { time: formatTime(total) }) : t("music.none")}</span>
        <button onClick={onAdd} disabled={busy}>{t("music.add")}</button>
      </div>
      {music.length === 0 && (
        <span className="empty">
          {keep ? t("music.emptyKeep") : t("music.emptySilent")}
        </span>
      )}
      {music.map((m, i) => (
        // 접근성: 곡 하나를 이름 붙은 묶음 하나로 (번호·이름·길이를 따로 읽히는 글 대신), 버튼 이름에 곡 이름
        <div key={m.id} role="group" aria-label={`${i + 1}. ${m.name} · ${formatTime(m.duration)}${missing.has(m.path) ? ` · ${t("music.missing")}` : ""}`}>
          <div className="track">
            <button
              className={`listen${pv.play?.id === m.id && pv.play.mode === "full" ? " on" : ""}`}
              onClick={() => listen(m)}
              disabled={missing.has(m.path)}
              aria-label={`${m.name} ${pv.play?.id === m.id && pv.play.mode === "full" ? t("music.stopListen") : t("music.listen")}`}
              title={pv.play?.id === m.id && pv.play.mode === "full" ? t("music.stopListen") : t("music.listenTitle")}
            >
              {pv.play?.id === m.id && pv.play.mode === "full" ? "■" : "▶"}
            </button>
            <span className="name" title={m.path} aria-hidden>
              {i + 1}. {m.name}
              {missing.has(m.path) && <span className="missing">{t("music.missing")}</span>}
            </span>
            <span className="mono dim small" aria-hidden>{formatTime(m.duration)}</span>
            {music.length > 1 && (
              <button
                className={m.first ? "on" : ""}
                aria-pressed={!!m.first}
                onClick={() => onFirst(m.first ? null : m.id)}
                aria-label={`${m.name} ${t("music.first")}`}
                title={m.first ? t("music.firstUnsetTitle") : t("music.firstSetTitle")}
              >
                {t("music.first")}
              </button>
            )}
            <button onClick={() => onMove(m.id, -1)} disabled={shuffle || i === 0} aria-label={`${m.name} ${t("music.up")}`} title={shuffle ? t("music.shuffleNoOrder") : t("music.up")}>↑</button>
            <button onClick={() => onMove(m.id, 1)} disabled={shuffle || i === music.length - 1} aria-label={`${m.name} ${t("music.down")}`} title={shuffle ? t("music.shuffleNoOrder") : t("music.down")}>↓</button>
            <button onClick={() => onRemove(m.id)} aria-label={`${m.name} ${t("music.remove")}`} title={t("music.remove")}>×</button>
          </div>
          {(m.first || fit.marks[i] || (norm && loudText(m.path))) && (
            <div className="tmarks">
              {m.first && music.length > 1 && <span className="tmark first">{t("music.firstMark")}</span>}
              {fit.marks[i] && <span className={`tmark ${fit.marks[i] === t("fit.unused") ? "unused" : "cut"}`}>{fit.marks[i]}</span>}
              {norm && loudText(m.path) && <span className="tmark loud mono">{loudText(m.path)}</span>}
            </div>
          )}
          {fit.cutPlay?.index === i && !missing.has(m.path) && (
            <div className="tmarks">
              <button
                className={`cutlisten${pv.play?.id === m.id && pv.play.mode === "cut" ? " on" : ""}`}
                onClick={() => listen(m, true)}
                title={t("music.cutListenTitle", { time: mmss(fit.cutPlay.to), lead: Math.round(fit.cutPlay.to - fit.cutPlay.from) })}
              >
                {pv.play?.id === m.id && pv.play.mode === "cut" ? t("music.cutListenStop") : t("music.cutListen", { time: mmss(fit.cutPlay.to) })}
              </button>
            </div>
          )}
          {pv.play?.id === m.id && (
            <div className="listenbar">
              <div
                className="lbar"
                role="slider"
                aria-label={t("music.position")}
                aria-valuemin={0}
                aria-valuemax={Math.round(m.duration)}
                aria-valuenow={Math.round(pv.play.at)}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  pv.seek(seekAt(e.clientX - r.left, r.width, m.duration));
                }}
              >
                {peaks?.[m.path] && <Wave peaks={peaks[m.path]} dur={m.duration} from={0} len={m.duration} bars={240} />}
                <div className="lplayed" style={{ width: `${Math.min(100, (pv.play.at / Math.max(0.01, m.duration)) * 100)}%` }} />
                {fit.cutPlay?.index === i && (
                  <div className="lcut" style={{ left: `${(fit.cutPlay.to / Math.max(0.01, m.duration)) * 100}%` }} />
                )}
                <div className="lhead" style={{ left: `${Math.min(100, (pv.play.at / Math.max(0.01, m.duration)) * 100)}%` }} />
              </div>
              <span className="mono dim small">{mmss(pv.play.at)} / {mmss(m.duration)}</span>
            </div>
          )}
        </div>
      ))}
      {music.length > 1 && (
        <div className="morder small">
          <div className="outmode-btns" role="radiogroup" aria-label={t("music.orderGroup")}>
            <button role="radio" aria-checked={!shuffle} className={!shuffle ? "on" : ""} onClick={() => onShuffleChange(false)}>{t("music.listOrder")}</button>
            <button role="radio" aria-checked={shuffle} className={shuffle ? "on" : ""} onClick={() => onShuffleChange(true)} title={t("music.shuffleTitle")}>
              {t("music.shuffle")}
            </button>
            {shuffle && <button onClick={onReshuffle} title={t("music.reshuffleTitle")}>{t("music.reshuffle")}</button>}
          </div>
          {fit.order && <div className="dim mono">{fit.order}</div>}
        </div>
      )}
      {music.length > 0 && (
        <label className="small check">
          <input type="checkbox" checked={repeat} onChange={(e) => onRepeatChange(e.target.checked)} />
          {shuffle && music.length > 1 ? t("music.repeatShuffle") : t("music.repeatFromStart")}
        </label>
      )}
      {music.length > 0 && (
        <label className="small check" title={t("music.normalizeTitle", { lufs: MUSIC_TARGET_LUFS })}>
          <input type="checkbox" checked={norm} onChange={(e) => onAudioChange({ musicNormalize: e.target.checked })} />
          {t("music.normalize", { lufs: MUSIC_TARGET_LUFS })}
        </label>
      )}
      {fit.text && <div className={`small ${fit.kind === "short" ? "warn" : fit.kind === "long" ? "accent" : "dim"}`}>{fit.text}</div>}
      <label className="small check" title={t("music.keepOriginalTitle")}>
        <input type="checkbox" checked={keep} onChange={(e) => onAudioChange({ originalAudio: e.target.checked ? "keep" : "drop" })} />
        {music.length ? t("music.keepOriginalMix") : t("music.keepOriginal")}
      </label>
      {keep && (
        <div className="vols small">
          <label title={t("music.originalVolumeTitle")}>
            {t("music.originalVolume")}
            <input type="range" min={0} max={2} step={0.05} value={audio.originalVolume} onChange={(e) => onAudioChange({ originalVolume: Number(e.target.value) })} onDoubleClick={() => onAudioChange({ originalVolume: 1 })} title={t("music.resetVolumeTitle")} />
            <span className="mono">{pct(audio.originalVolume)}</span>
          </label>
          {music.length > 0 && (
            <label>
              {t("music.musicVolume")}
              <input type="range" min={0} max={2} step={0.05} value={audio.musicVolume} onChange={(e) => onAudioChange({ musicVolume: Number(e.target.value) })} onDoubleClick={() => onAudioChange({ musicVolume: 1 })} title={t("music.resetVolumeTitle")} />
              <span className="mono">{pct(audio.musicVolume)}</span>
            </label>
          )}
          <span className="dim">{t("music.previewHint")}</span>
        </div>
      )}
      {!!peaksReady && <div className="small dim">{t("music.makingPeaks", { count: peaksReady })}</div>}
      {!!measuring && <div className="small dim">{t("music.measuring", { count: measuring })}</div>}
    </section>
  );
}
