import { formatTime, type Clips, type EditorClip } from "../core/editor";
import { COLOR_STYLES, type ClipColorStyle } from "../core/color";
import { unitName, units } from "../core/compound";

const used = (c: EditorClip) => (c.segments.length ? c.segments.reduce((a, s) => a + s.end - s.start, 0) : c.duration);
const pieces = (c: EditorClip) => Math.max(1, c.segments.length);

/**
 * 타임라인의 클립 목록: 파일 하나 또는 컴파운드 하나가 한 줄. 순서, 빼기, 원래대로, 컴파운드 풀기, 원본 없음 → 다시 연결.
 * 편집은 타임라인에서 한다.
 */
export function ClipList({
  clips, onFocus, onAdd, onRemove, onMove, onReset, onDissolve, onClearAll, busy, missing, onRelink, colorInfo, colorMode, onClipStyle,
}: {
  clips: Clips;
  onFocus: (id: string) => void;
  onAdd: () => void;
  /** 단위 키(파일 id 또는 컴파운드 id) */
  onRemove: (key: string) => void;
  onMove: (key: string, d: -1 | 1) => void;
  onReset: (id: string) => void;
  onDissolve: (compound: string) => void;
  onClearAll: () => void;
  busy: boolean;
  missing: Set<string>;
  onRelink: (id: string) => void;
  colorInfo: (c: EditorClip) => string | null;
  colorMode: "none" | "auto" | "lut";
  /** 색 스타일 지정 (undefined = 프로젝트 설정 따름). 컴파운드 구성원 id를 주면 컴파운드 전체에 */
  onClipStyle: (id: string, style: ClipColorStyle | undefined) => void;
}) {
  const us = units(clips);
  const shared = (path: string) => clips.filter((c) => c.path === path).length > 1;
  return (
    <aside className="clips">
      <div className="panel-head">
        <b>클립</b>
        <span>
          {clips.length > 0 && <button onClick={onClearAll} title="모든 영상 빼기 (음악은 유지, 실행 취소 가능)">비우기</button>}{" "}
          <button onClick={onAdd} disabled={busy}>{busy ? "읽는 중…" : "파일 추가"}</button>
        </span>
      </div>
      {clips.length === 0 && <p className="empty">영상 파일을 여기로 끌어다 놓거나 "파일 추가"를 누르세요. 넣은 순서대로 타임라인에 이어 붙습니다.</p>}
      {us.map((u, ui) => {
        const members = clips.slice(u.first, u.last + 1);
        const head = members[0];
        const isComp = !!u.compound;
        const total = members.reduce((a, c) => a + used(c), 0);
        const lost = members.filter((c) => missing.has(c.path));
        const info = colorInfo(head);
        return (
          <div
            key={u.key}
            className={`clip ${isComp ? "compound-clip" : ""} ${lost.length ? "missing-clip" : ""}`}
            onClick={() => onFocus(head.id)}
            title="클릭하면 타임라인에서 이 클립 위치로 이동"
          >
            <div className="clip-title">
              <span className="swatch" style={{ background: color(ui) }} />
              {isComp && <span className="cbadge" aria-hidden>▣</span>}
              <span className="name" title={isComp ? members.map((c) => c.name).join("\n") : head.path}>{unitName(clips, u)}</span>
              <span className="mono dim">{formatTime(isComp ? total : head.duration)}</span>
            </div>
            <div className="dim small">
              {isComp
                ? `컴파운드 클립 · 파일 ${new Set(members.map((c) => c.path)).size}개 · 조각 ${members.reduce((a, c) => a + pieces(c), 0)}개`
                : head.segments.length
                  ? `조각 ${head.segments.length}개 · 사용 ${formatTime(total)}${shared(head.path) ? " · 파일 일부" : ""}`
                  : "전체 사용"}
            </div>
            {isComp && (
              // 구성 파일은 접어서 이름만 (파일별 설정은 없음: 색·순서·빼기는 컴파운드 단위)
              <details className="members small dim" onClick={(e) => e.stopPropagation()}>
                <summary>구성 파일 보기</summary>
                <ul>
                  {members.map((c) => (
                    <li key={c.id}>
                      <span className="name" title={c.path}>{c.name}</span>
                      <span className="mono">{formatTime(used(c))}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {info && <div className="dim small colorinfo">{info}</div>}
            {colorMode !== "none" && (
              <div className="clip-style" onClick={(e) => e.stopPropagation()}>
                <select
                  aria-label={`${unitName(clips, u)} 색 스타일`}
                  value={head.colorStyle ?? ""}
                  onChange={(e) => onClipStyle(head.id, (e.target.value || undefined) as ClipColorStyle | undefined)}
                  title={isComp ? "이 컴파운드 전체에 색 스타일 하나를 씁니다" : "이 파일에만 다른 색 스타일을 쓰려면 고르세요"}
                >
                  <option value="">색: 프로젝트 설정 따름</option>
                  {colorMode === "auto" && COLOR_STYLES.map((x) => <option key={x.id} value={x.id}>색: {x.label} ({isComp ? "이 컴파운드" : "이 파일"})</option>)}
                  <option value="none">색: 보정 없음 ({isComp ? "이 컴파운드" : "이 파일"})</option>
                </select>
              </div>
            )}
            {lost.map((c) => (
              <div key={c.id} className="missing" onClick={(e) => e.stopPropagation()}>
                {isComp ? `${c.name}: ` : ""}원본 없음 (드라이브 분리·이동·삭제) <button onClick={() => onRelink(c.id)}>다시 연결…</button>
              </div>
            ))}
            <div className="clip-actions" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => onMove(u.key, -1)} disabled={ui === 0} aria-label="위로" title="타임라인에서 앞으로">↑</button>
              <button onClick={() => onMove(u.key, 1)} disabled={ui === us.length - 1} aria-label="아래로" title="타임라인에서 뒤로">↓</button>
              <button onClick={() => onRemove(u.key)} title={isComp ? "이 컴파운드를 타임라인에서 빼기" : "이 파일을 타임라인에서 빼기"}>빼기</button>
              {isComp && <button onClick={() => onDissolve(u.compound!)} title="컴파운드를 풀어 구성 파일을 각각의 클립으로 되돌립니다">컴파운드 풀기</button>}
              {!isComp && head.segments.length > 0 && !shared(head.path) && (
                <button onClick={() => onReset(head.id)} title="자르기를 모두 취소하고 파일 전체를 사용">원래대로</button>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
}

const PALETTE = ["#4f8cff", "#34c38f", "#f1b44c", "#e8618c", "#9b7dff", "#3fc1d6"];
export const color = (i: number) => PALETTE[i % PALETTE.length];
