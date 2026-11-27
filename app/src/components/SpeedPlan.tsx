import { useEffect, useState } from "react";
import { formatDuration } from "../core/eta";
import type { OptionId, Plan, SpeedOption } from "../core/speedPlan";

/** 큐에 넣기 전 속도 선택 창: 이 Mac에서 잰 예상 시간으로 방식을 고른다 */
export function SpeedPlanDialog({ plan, where, onPick, onCancel }: { plan: Plan; where: string; onPick: (o: SpeedOption) => void; onCancel: () => void }) {
  const [sel, setSel] = useState<OptionId>(plan.best);
  const best = plan.options.find((o) => o.id === plan.best)!;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCancel]);
  const diff = (o: SpeedOption) => {
    const d = best.estSec - o.estSec;
    if (o.id === best.id) return "기본";
    return d >= 0 ? `${formatDuration(d)} 빠름` : `${formatDuration(-d)} 느림`;
  };
  const pick = plan.options.find((o) => o.id === sel)!;
  return (
    <div className="modal-back" onMouseDown={onCancel}>
      <div className="modal speed" role="dialog" aria-label="인코딩 속도 선택" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <b>더 빠르게 인코딩할 수 있습니다</b>
          <span className="small dim">{where}</span>
          <button onClick={onCancel} aria-label="닫기">×</button>
        </div>
        <ul className="speedopts">
          {plan.options.map((o) => (
            <li key={o.id} className={sel === o.id ? "on" : ""} onClick={() => setSel(o.id)}>
              <input type="radio" name="speedopt" checked={sel === o.id} onChange={() => setSel(o.id)} />
              <div>
                <div>
                  <b>{o.label}</b>{" "}
                  <span className={`tag ${o.changesLook ? "warn" : "ok"}`}>{o.changesLook ? "결과가 달라짐" : "화질 같음"}</span>
                </div>
                <div className="small dim">{o.detail}</div>
              </div>
              <div className="speedest">
                <b className="mono">약 {formatDuration(o.estSec)}</b>
                <div className="small dim">{diff(o)} · {o.speed.toFixed(1)}배속</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="checkfoot">
          <span className="small dim">이 Mac에서 방금 잰 값으로 계산했습니다 (분석·이어 붙이기 시간 포함). 기본값은 화질이 같은 방법 중 가장 빠른 것입니다.</span>
          <button onClick={onCancel}>취소</button>
          <button className="primary" onClick={() => onPick(pick)}>이대로 큐에 추가</button>
        </div>
      </div>
    </div>
  );
}
