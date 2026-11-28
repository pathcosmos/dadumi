import { formatTime, musicTotal, type MusicItem } from "../core/editor";
import { firstSong, layoutMusic } from "../core/musicLayout";
import { MUSIC_TARGET_LUFS, normalizeGainDb } from "../core/buildCommand";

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
    if (!used.has(i)) marks[i] = "사용 안 함";
  });
  if (cut) marks[cut.index] = `${formatTime(cut.length)}에서 잘림`;
  let kind: "none" | "short" | "long" | "repeat" | "exact" = "none";
  let text = "";
  if (!music.length || videoTotal <= 0) kind = "none";
  else if (layout.silence > 0.05) {
    kind = "short";
    text = `음악이 영상(${formatTime(videoTotal)})보다 ${formatTime(layout.silence)} 짧아 끝이 무음입니다`;
  } else if (rounds > 0) {
    kind = "repeat";
    text = `음악이 짧아 ${seed !== undefined ? "바퀴마다 곡을 새로 섞어" : first !== undefined ? "시작곡 뒤로 목록 순서대로" : "처음 곡부터"} ${rounds + 1}바퀴 반복해 영상 길이(${formatTime(videoTotal)})를 채우고, 영상이 끝나는 지점에서 잘라${fadeOut > 0 ? ` 끝 ${fadeOut}초를 서서히 줄입니다` : "냅니다"}`;
  } else if (total > videoTotal + 0.05) {
    kind = "long";
    const unused = music
      .map((_, i) => i)
      .filter((i) => !used.has(i))
      .map((i) => `${i + 1}번`);
    text =
      `음악(합계 ${formatTime(total)})이 영상(${formatTime(videoTotal)})보다 ${formatTime(total - videoTotal)} 길어서, 영상이 끝나는 지점에서 잘립니다. ` +
      (cut
        ? `${cut.index + 1}번 곡은 ${formatTime(cut.length)}까지 쓰고`
        : "마지막 곡은 끝까지 쓰고") +
      (fadeOut > 0
        ? ` 끝 ${fadeOut}초는 서서히 줄입니다.`
        : " 바로 끊깁니다.") +
      (unused.length ? ` ${unused.join("·")} 곡은 쓰이지 않습니다.` : "");
  } else {
    kind = "exact";
    text = `음악 길이가 영상과 맞습니다${fadeOut > 0 ? ` (끝 ${fadeOut}초는 서서히 줄임)` : ""}`;
  }
  // 무작위이거나 시작곡이 있을 때 실제로 나오는 순서 (목록 번호, 길면 앞부분만)
  const SHOW = 12;
  const seq = layout.placements.map((p) => p.index + 1);
  const order = (seed === undefined && first === undefined) || !seq.length ? "" : `재생 순서: ${seq.slice(0, SHOW).join(" → ")}${seq.length > SHOW ? ` … (모두 ${seq.length}곡)` : ""}`;
  return { kind, text, marks, order };
}

export function MusicPanel({
  music, videoTotal, onAdd, onRemove, onMove, busy, missing, repeat, onRepeatChange, fadeOut, audio, onAudioChange, peaksReady, loudness = {},
  shuffle, seed, onShuffleChange, onReshuffle, onFirst,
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
}) {
  const total = musicTotal(music);
  const fit = musicFit(music, videoTotal, repeat, fadeOut, shuffle ? seed : undefined);
  const keep = audio.originalAudio === "keep";
  const norm = audio.musicNormalize;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const measuring = norm ? music.filter((m) => loudness[m.path] === undefined && !missing.has(m.path)).length : 0;
  /** 곡마다: 잰 크기와 맞추려고 더하거나 빼는 양 */
  const loudText = (path: string) => {
    const l = loudness[path];
    if (l === undefined) return missing.has(path) ? null : "크기 재는 중…";
    const g = normalizeGainDb(l);
    return `${l.toFixed(1)} LUFS → ${g === 0 ? "그대로" : `${g > 0 ? "+" : ""}${g.toFixed(1)}dB`}`;
  };
  return (
    <section className="music">
      <div className="panel-head">
        <b>음악</b>
        <span className="mono dim small">{music.length ? `합계 ${formatTime(total)}` : "없음"}</span>
        <button onClick={onAdd} disabled={busy}>음악 추가</button>
      </div>
      {music.length === 0 && (
        <span className="empty">
          {keep ? "음악이 없으면 원본 영상 소리만 들어갑니다." : "음악이 없으면 무음 영상이 만들어집니다."} 파일을 끌어다 놓아도 됩니다.
        </span>
      )}
      {music.map((m, i) => (
        <div key={m.id}>
          <div className="track">
            <span className="name" title={m.path}>
              {i + 1}. {m.name}
              {missing.has(m.path) && <span className="missing"> (파일 없음)</span>}
            </span>
            <span className="mono dim small">{formatTime(m.duration)}</span>
            {music.length > 1 && (
              <button
                className={m.first ? "on" : ""}
                aria-pressed={!!m.first}
                onClick={() => onFirst(m.first ? null : m.id)}
                title={m.first ? "시작곡 해제" : "시작곡으로 정하기: 목록 순서든 무작위든 영상 맨 처음에 이 곡이 나옵니다"}
              >
                시작
              </button>
            )}
            <button onClick={() => onMove(m.id, -1)} disabled={shuffle || i === 0} aria-label="위로" title={shuffle ? "무작위 순서에서는 목록 순서를 쓰지 않습니다" : "위로"}>↑</button>
            <button onClick={() => onMove(m.id, 1)} disabled={shuffle || i === music.length - 1} aria-label="아래로" title={shuffle ? "무작위 순서에서는 목록 순서를 쓰지 않습니다" : "아래로"}>↓</button>
            <button onClick={() => onRemove(m.id)} aria-label="음악 삭제" title="음악 삭제">×</button>
          </div>
          {(m.first || fit.marks[i] || (norm && loudText(m.path))) && (
            <div className="tmarks">
              {m.first && music.length > 1 && <span className="tmark first">시작곡</span>}
              {fit.marks[i] && <span className={`tmark ${fit.marks[i] === "사용 안 함" ? "unused" : "cut"}`}>{fit.marks[i]}</span>}
              {norm && loudText(m.path) && <span className="tmark loud mono">{loudText(m.path)}</span>}
            </div>
          )}
        </div>
      ))}
      {music.length > 1 && (
        <div className="morder small">
          <div className="outmode-btns" role="radiogroup" aria-label="음악 순서">
            <button role="radio" aria-checked={!shuffle} className={!shuffle ? "on" : ""} onClick={() => onShuffleChange(false)}>목록 순서</button>
            <button role="radio" aria-checked={shuffle} className={shuffle ? "on" : ""} onClick={() => onShuffleChange(true)} title="같은 곡이 이어지지 않게 섞습니다. 한 곡이 다시 나오기 전에 다른 곡이 모두 한 번씩 나옵니다">
              무작위
            </button>
            {shuffle && <button onClick={onReshuffle} title="새 순서로 다시 섞습니다">다시 섞기</button>}
          </div>
          {fit.order && <div className="dim mono">{fit.order}</div>}
        </div>
      )}
      {music.length > 0 && (
        <label className="small check">
          <input type="checkbox" checked={repeat} onChange={(e) => onRepeatChange(e.target.checked)} />
          음악이 영상보다 짧으면 {shuffle && music.length > 1 ? "곡을 다시 섞어" : "처음 곡부터"} 반복해서 채우기
        </label>
      )}
      {music.length > 0 && (
        <label className="small check" title={`곡마다 소리 크기(라우드니스)를 재서 모두 ${MUSIC_TARGET_LUFS} LUFS로 맞춥니다. 키운 곡의 큰 소리는 찢어지지 않게 눌러 줍니다`}>
          <input type="checkbox" checked={norm} onChange={(e) => onAudioChange({ musicNormalize: e.target.checked })} />
          곡마다 소리 크기 맞추기 (모두 {MUSIC_TARGET_LUFS} LUFS)
        </label>
      )}
      {fit.text && <div className={`small ${fit.kind === "short" ? "warn" : fit.kind === "long" ? "accent" : "dim"}`}>{fit.text}</div>}
      <label className="small check" title="원본 영상에 녹음된 소리를 결과에 넣습니다. 음악이 있으면 함께 섞습니다">
        <input type="checkbox" checked={keep} onChange={(e) => onAudioChange({ originalAudio: e.target.checked ? "keep" : "drop" })} />
        원본 영상 소리 유지{music.length ? " (음악과 섞기)" : ""}
      </label>
      {keep && (
        <div className="vols small">
          <label title="원본 영상에 녹음된 소리의 크기 (100% = 그대로)">
            원본 소리
            <input type="range" min={0} max={2} step={0.05} value={audio.originalVolume} onChange={(e) => onAudioChange({ originalVolume: Number(e.target.value) })} onDoubleClick={() => onAudioChange({ originalVolume: 1 })} title="두 번 누르면 100%" />
            <span className="mono">{pct(audio.originalVolume)}</span>
          </label>
          {music.length > 0 && (
            <label>
              음악
              <input type="range" min={0} max={2} step={0.05} value={audio.musicVolume} onChange={(e) => onAudioChange({ musicVolume: Number(e.target.value) })} onDoubleClick={() => onAudioChange({ musicVolume: 1 })} title="두 번 누르면 100%" />
              <span className="mono">{pct(audio.musicVolume)}</span>
            </label>
          )}
          <span className="dim">미리보기 재생에서는 원본 소리만 들립니다 (음악은 인코딩 결과에만)</span>
        </div>
      )}
      {!!peaksReady && <div className="small dim">음악 파형 만드는 중… ({peaksReady}곡)</div>}
      {!!measuring && <div className="small dim">음악 소리 크기 재는 중… ({measuring}곡, 긴 곡은 몇 초)</div>}
    </section>
  );
}
