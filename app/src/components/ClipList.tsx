import { formatTime, type Clips } from "../core/editor";
import { COLOR_STYLES, type ClipColorStyle } from "../core/color";

/** 미디어(영상 파일) 목록: 순서, 빼기, 원래대로, 원본 없음 → 다시 연결. 편집은 타임라인에서 한다. */
export function ClipList({
  clips, onFocus, onAdd, onRemove, onMove, onReset, onClearAll, busy, missing, onRelink, colorInfo, colorMode, onClipStyle,
}: {
  clips: Clips;
  onFocus: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, d: -1 | 1) => void;
  onReset: (id: string) => void;
  onClearAll: () => void;
  busy: boolean;
  missing: Set<string>;
  onRelink: (id: string) => void;
  colorInfo: (c: Clips[number]) => string | null;
  colorMode: "none" | "auto" | "lut";
  /** 파일별 색 스타일 지정 (undefined = 프로젝트 설정 따름) */
  onClipStyle: (id: string, style: ClipColorStyle | undefined) => void;
}) {
  return (
    <aside className="clips">
      <div className="panel-head">
        <b>영상 파일</b>
        <span>
          {clips.length > 0 && <button onClick={onClearAll} title="모든 영상 파일 빼기 (음악은 유지, 실행 취소 가능)">비우기</button>}{" "}
          <button onClick={onAdd} disabled={busy}>{busy ? "읽는 중…" : "파일 추가"}</button>
        </span>
      </div>
      {clips.length === 0 && <p className="empty">영상 파일을 여기로 끌어다 놓거나 "파일 추가"를 누르세요. 넣은 순서대로 타임라인에 이어 붙습니다.</p>}
      {clips.map((c, ci) => {
        const used = c.segments.length ? c.segments.reduce((a, s) => a + s.end - s.start, 0) : c.duration;
        return (
          <div key={c.id} className={`clip ${missing.has(c.path) ? "missing-clip" : ""}`} onClick={() => onFocus(c.id)} title="클릭하면 타임라인에서 이 파일 위치로 이동">
            <div className="clip-title">
              <span className="swatch" style={{ background: color(ci) }} />
              <span className="name" title={c.path}>{c.name}</span>
              <span className="mono dim">{formatTime(c.duration)}</span>
            </div>
            <div className="dim small">
              {c.segments.length ? `조각 ${c.segments.length}개 · 사용 ${formatTime(used)}` : "전체 사용"}
            </div>
            {colorInfo(c) && <div className="dim small colorinfo">{colorInfo(c)}</div>}
            {colorMode !== "none" && (
              <div className="clip-style" onClick={(e) => e.stopPropagation()}>
                <select
                  aria-label={`${c.name} 색 스타일`}
                  value={c.colorStyle ?? ""}
                  onChange={(e) => onClipStyle(c.id, (e.target.value || undefined) as ClipColorStyle | undefined)}
                  title="이 파일에만 다른 색 스타일을 쓰려면 고르세요"
                >
                  <option value="">색: 프로젝트 설정 따름</option>
                  {colorMode === "auto" && COLOR_STYLES.map((x) => <option key={x.id} value={x.id}>색: {x.label} (이 파일)</option>)}
                  <option value="none">색: 보정 없음 (이 파일)</option>
                </select>
              </div>
            )}
            {missing.has(c.path) && (
              <div className="missing" onClick={(e) => e.stopPropagation()}>
                원본 없음 (드라이브 분리·이동·삭제) <button onClick={() => onRelink(c.id)}>다시 연결…</button>
              </div>
            )}
            <div className="clip-actions" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => onMove(c.id, -1)} disabled={ci === 0} aria-label="위로" title="타임라인에서 앞으로">↑</button>
              <button onClick={() => onMove(c.id, 1)} disabled={ci === clips.length - 1} aria-label="아래로" title="타임라인에서 뒤로">↓</button>
              <button onClick={() => onRemove(c.id)} title="이 파일을 타임라인에서 빼기">빼기</button>
              {c.segments.length > 0 && <button onClick={() => onReset(c.id)} title="자르기를 모두 취소하고 파일 전체를 사용">원래대로</button>}
            </div>
          </div>
        );
      })}
    </aside>
  );
}

const PALETTE = ["#4f8cff", "#34c38f", "#f1b44c", "#e8618c", "#9b7dff", "#3fc1d6"];
export const color = (i: number) => PALETTE[i % PALETTE.length];
