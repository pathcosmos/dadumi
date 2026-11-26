import { formatTime, musicTotal, type MusicItem } from "../core/editor";
import { layoutMusic } from "../core/musicLayout";

export function MusicPanel({
  music, videoTotal, onAdd, onRemove, onMove, busy, missing, repeat, onRepeatChange,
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
}) {
  const total = musicTotal(music);
  const layout = layoutMusic(music.map((m) => m.duration), videoTotal, repeat);
  const rounds = layout.placements.reduce((a, p) => Math.max(a, p.round), 0);
  const short = music.length > 0 && videoTotal > 0 && layout.silence > 0.05;
  return (
    <section className="music">
      <div className="panel-head">
        <b>음악</b>
        <span className="mono dim small">{music.length ? `합계 ${formatTime(total)}` : "없음"}</span>
        <button onClick={onAdd} disabled={busy}>음악 추가</button>
      </div>
      {music.length === 0 && <span className="empty">음악이 없으면 무음 영상이 만들어집니다. 파일을 끌어다 놓아도 됩니다.</span>}
      {music.map((m, i) => (
        <div key={m.id} className="track">
          <span className="name" title={m.path}>{i + 1}. {m.name}{missing.has(m.path) && <span className="missing"> (파일 없음)</span>}</span>
          <span className="mono dim small">{formatTime(m.duration)}</span>
          <button onClick={() => onMove(m.id, -1)} disabled={i === 0} aria-label="위로" title="위로">↑</button>
          <button onClick={() => onMove(m.id, 1)} disabled={i === music.length - 1} aria-label="아래로" title="아래로">↓</button>
          <button onClick={() => onRemove(m.id)} aria-label="음악 삭제" title="음악 삭제">×</button>
        </div>
      ))}
      {music.length > 0 && (
        <label className="small check">
          <input type="checkbox" checked={repeat} onChange={(e) => onRepeatChange(e.target.checked)} />
          음악이 영상보다 짧으면 처음 곡부터 반복해서 채우기
        </label>
      )}
      {music.length > 0 && videoTotal > 0 && (
        <div className={`small ${short ? "warn" : "dim"}`}>
          {short
            ? `음악이 영상(${formatTime(videoTotal)})보다 ${formatTime(layout.silence)} 짧아 끝이 무음입니다`
            : `영상 길이(${formatTime(videoTotal)})만큼 순서대로 채우고${rounds > 0 ? ` (${rounds + 1}바퀴 반복)` : ""} 끝에서 잘라 페이드아웃합니다`}
        </div>
      )}
    </section>
  );
}
