import { useState } from "react";
import { basename, QUALITY_LEVELS, type EncodeMode, type QualityLevel, type UiSettings } from "../core/editor";
import { COLOR_STYLES, type ColorStyle } from "../core/color";
import type { Preset } from "../core/presets";
import { NAME_TOKENS } from "../core/naming";
import type { VideoCodec } from "../core/project";
import type { Caps } from "../core/selfCheck";

const FPS = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
const CODECS: [VideoCodec, string][] = [
  ["hevc_videotoolbox", "H.265 (하드웨어, 빠름)"],
  ["h264_videotoolbox", "H.264 (하드웨어, 빠름)"],
  ["libx265", "H.265 (소프트웨어, 느림)"],
  ["libx264", "H.264 (소프트웨어, 느림)"],
];
const MODE_LABEL: Record<EncodeMode, string> = { auto: "자동 화질", fixed: "고정 비트레이트", software: "소프트웨어 2-pass" };
const RES_LABEL: Record<string, string> = { source: "원본 해상도", "2160": "4K", "1080": "1080p", "720": "720p" };

/** 접을 수 있는 설정 묶음. 제목 옆에 현재 값 요약을 보여 준다. 열림 상태는 기억한다. */
function Group({ id, title, summary, defaultOpen, children }: { id: string; title: string; summary: string; defaultOpen: boolean; children: React.ReactNode }) {
  const key = `group:${id}`;
  const [open, setOpen] = useState(() => (localStorage.getItem(key) ?? (defaultOpen ? "1" : "0")) === "1");
  return (
    <details className="group" open={open} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpen(o); localStorage.setItem(key, o ? "1" : "0"); }}>
      <summary>
        <b>{title}</b>
        {!open && <span className="dim small sum">{summary}</span>}
      </summary>
      <div className="form">{children}</div>
    </details>
  );
}

/** 출력 설정 (탭 안). 큐에 추가 버튼은 오른쪽 열 아래 고정 영역에 있다. */
export function OutputPanel({
  s, onChange, presets, tool, caps, onOpenCheck, sysSummary, onApplyRecommend, onSavePreset, onLoadPreset, onDeletePreset, outDir, namePreview, onPickDir, onPickLut, onCompareColor,
}: {
  s: UiSettings;
  onChange: (s: UiSettings) => void;
  /** 실제로 쓸 출력 폴더 (설정이 없으면 기본 폴더) */
  outDir: string;
  /** 현재 규칙으로 만들어질 파일 이름 */
  namePreview: string;
  onPickDir: () => void;
  onPickLut: () => void;
  onCompareColor: () => void;
  presets: Preset[];
  tool: { path: string; bundled: boolean } | null;
  /** 이 Mac에서 쓸 수 있는 인코더·기능 (환경 점검 결과). 없으면 모두 표시 */
  caps: Caps | null;
  onOpenCheck: () => void;
  sysSummary: string | null;
  onApplyRecommend: () => void;
  onSavePreset: (name: string) => void;
  onLoadPreset: (name: string) => void;
  onDeletePreset: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState("");
  const codecOk = (c: VideoCodec) => !caps || { hevc_videotoolbox: caps.hwHevc, h264_videotoolbox: caps.hwH264, libx265: caps.x265, libx264: caps.x264 }[c];
  const autoOk = !caps || (caps.hwHevc && caps.vmaf);
  const softOk = !caps || caps.x265;
  const NA = " — 이 Mac에서 사용 불가";
  const set = <K extends keyof UiSettings>(k: K, v: UiSettings[K]) => onChange({ ...s, [k]: v });
  const short = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");
  const encSummary =
    s.encodeMode === "auto" ? `${MODE_LABEL.auto} · ${QUALITY_LEVELS[s.quality].label.split(" ")[0]}` : `${MODE_LABEL[s.encodeMode]} · ${s.videoBitrateMbps}Mbps`;
  const styleLabel = COLOR_STYLES.find((x) => x.id === (s.colorStyle ?? "auto"))?.label ?? "";
  const colorLabel = s.color === "auto" ? `${styleLabel} · ${Math.round((s.colorStrength ?? 0.7) * 100)}%` : s.color === "lut" ? "LUT" : "없음";
  const vidSummary = `${RES_LABEL[s.resolution]} · ${s.fps === "source" ? "원본 fps" : `${s.fps}fps`} · 페이드 인 ${s.musicFadeInSec ?? 0}초 · 아웃 ${s.musicFadeOutSec}초`;

  return (
    <section className="output">
      <Group id="encode" title="인코딩" summary={encSummary} defaultOpen>
        <label>방식
          <select value={s.encodeMode} onChange={(e) => set("encodeMode", e.target.value as EncodeMode)}>
            <option value="auto" disabled={!autoOk}>자동 화질 (하드웨어, 권장){autoOk ? "" : NA}</option>
            <option value="fixed">고정 비트레이트</option>
            {/* x265가 없는 ffmpeg(LGPL판)에서는 숨김. 지금 선택돼 있으면 사용 불가 표시로 남긴다 */}
            {(softOk || s.encodeMode === "software") && (
              <option value="software" disabled={!softOk}>소프트웨어 2-pass (최고 효율, 매우 느림){softOk ? "" : NA}</option>
            )}
          </select>
        </label>
        {s.encodeMode === "auto" && (
          <>
            <label>화질 단계
              <select value={s.quality} onChange={(e) => set("quality", e.target.value as QualityLevel)}>
                {(Object.keys(QUALITY_LEVELS) as QualityLevel[]).map((k) => <option key={k} value={k}>{QUALITY_LEVELS[k].label}</option>)}
              </select>
            </label>
            <div className="small dim">
              작업 시작 때 영상 몇 군데를 시험 인코딩해(1~2분) 목표 화질(VMAF {QUALITY_LEVELS[s.quality].targetVmaf})에 맞춥니다. 평균 상한 {QUALITY_LEVELS[s.quality].capMbps}Mbps.
            </div>
          </>
        )}
        {s.encodeMode === "fixed" && (
          <label>코덱
            <select value={s.codec} onChange={(e) => set("codec", e.target.value as VideoCodec)}>
              {CODECS.filter(([v]) => codecOk(v) || v === s.codec).map(([v, n]) => <option key={v} value={v} disabled={!codecOk(v)}>{n}{codecOk(v) ? "" : NA}</option>)}
            </select>
          </label>
        )}
        {s.encodeMode !== "auto" && (
          <label>영상 비트레이트 (Mbps)
            <input type="number" min={1} max={500} value={s.videoBitrateMbps} onChange={(e) => set("videoBitrateMbps", Math.max(1, Number(e.target.value) || 1))} />
          </label>
        )}
        {s.encodeMode === "software" && <div className="small warn">하드웨어보다 약 12배 오래 걸립니다 (1시간 영상이면 수 시간).</div>}
      </Group>

      <Group id="video" title="영상 · 음악" summary={vidSummary} defaultOpen>
        <div className="two">
          <label>해상도
            <select value={s.resolution} onChange={(e) => set("resolution", e.target.value as UiSettings["resolution"])}>
              <option value="source">원본 (첫 파일)</option>
              <option value="2160">4K (짧은 변 2160)</option>
              <option value="1080">1080p</option>
              <option value="720">720p</option>
            </select>
          </label>
          <label>프레임레이트
            <select value={String(s.fps)} onChange={(e) => set("fps", e.target.value === "source" ? "source" : Number(e.target.value))}>
              <option value="source">원본 (첫 파일)</option>
              {FPS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
        </div>
        <div className="two">
          <label title="영상이 시작할 때 음악 소리를 0에서 서서히 키우는 시간 (0이면 바로 시작)">음악 페이드인 (초)
            <input type="number" min={0} max={30} step={0.5} value={s.musicFadeInSec ?? 0} onChange={(e) => set("musicFadeInSec", Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label title="영상이 끝날 때 음악 소리를 서서히 줄이는 시간 (0이면 바로 끊김)">음악 페이드아웃 (초)
            <input type="number" min={0} max={30} step={0.5} value={s.musicFadeOutSec} onChange={(e) => set("musicFadeOutSec", Math.max(0, Number(e.target.value) || 0))} />
          </label>
        </div>
      </Group>

      <Group id="color" title="색 보정" summary={colorLabel} defaultOpen>
        <label>방식
          <select value={s.color} onChange={(e) => set("color", e.target.value as UiSettings["color"])}>
            <option value="auto">자동 (클립마다 분석한 고정 보정)</option>
            <option value="lut">LUT 파일 (.cube)</option>
            <option value="none">없음</option>
          </select>
        </label>
        {s.color === "auto" && (
          <>
            <label>스타일
              <select value={s.colorStyle ?? "auto"} onChange={(e) => set("colorStyle", e.target.value as ColorStyle)}>
                {COLOR_STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </label>
            <div className="small dim">{COLOR_STYLES.find((x) => x.id === (s.colorStyle ?? "auto"))?.desc}</div>
            <button onClick={onCompareColor} title="지금 보고 있는 장면을 스타일별로 실제 렌더해 비교">스타일 비교…</button>
            <label>강도 {Math.round((s.colorStrength ?? 0.7) * 100)}%
              <input type="range" min={0} max={100} step={5} value={Math.round((s.colorStrength ?? 0.7) * 100)} onChange={(e) => set("colorStrength", Number(e.target.value) / 100)} />
            </label>
            <div className="small dim">파일마다 밝기 범위·평균·채도를 재서 고정값으로 맞춥니다(대비·밝기·채도, 과보정 한계 있음). 컴파운드 클립은 구성 파일을 함께 반영한 값 하나를 씁니다. 왼쪽 목록에 클립별 보정 값이 나오고, 재생 화면에서 "보정 미리보기"로 대략 볼 수 있습니다.</div>
          </>
        )}
        {s.color === "lut" && (
          <>
            <div className="saveloc">
              <div className="row">
                <span className="mono small path" title={s.lutPath ?? ""}>{s.lutPath ? basename(s.lutPath) : "LUT 파일 없음"}</span>
                <button onClick={onPickLut}>LUT 선택…</button>
              </div>
            </div>
            <div className="small dim">다른 편집·색 보정 프로그램에서 내보낸 3D LUT(.cube)를 모든 클립에 그대로 적용합니다. 미리보기는 지원하지 않으니 인코딩 결과로 확인하세요.</div>
          </>
        )}
      </Group>

      <Group id="save" title="저장" summary={s.askEachTime ? "매번 묻기" : `${short(outDir)} · ${basename(namePreview)}`} defaultOpen>
        <div className="saveloc">
          <div className="row">
            <span className="mono small path" title={outDir}>{s.askEachTime ? "매번 묻기" : short(outDir)}</span>
            <button onClick={onPickDir} disabled={s.askEachTime}>변경…</button>
            {s.outputDir && !s.askEachTime && <button onClick={() => set("outputDir", null)} title="기본 폴더 (~/Movies/Dadumi)">기본</button>}
          </div>
          <label className="small dim">파일 이름 규칙
            <input value={s.nameRule} onChange={(e) => set("nameRule", e.target.value)} title={NAME_TOKENS.map(([t, d]) => `${t}  ${d}`).join("\n")} disabled={s.askEachTime} />
          </label>
          {!s.askEachTime && <div className="small dim">→ {basename(namePreview)} (같은 이름이 있으면 _2, _3…)</div>}
          <label className="small check">
            <input type="checkbox" checked={s.askEachTime} onChange={(e) => set("askEachTime", e.target.checked)} />
            매번 저장 위치와 이름 묻기
          </label>
        </div>
      </Group>

      <Group id="presets" title="프리셋" summary={presets.length ? `${presets.length}개 저장됨` : "없음"} defaultOpen={false}>
        <div className="presets">
          <select value={picked} onChange={(e) => { setPicked(e.target.value); if (e.target.value) { onLoadPreset(e.target.value); setName(e.target.value); } }}>
            <option value="">프리셋 불러오기…</option>
            {presets.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          </select>
          {picked && <button onClick={() => { onDeletePreset(picked); setPicked(""); }} title="선택한 프리셋 삭제">삭제</button>}
          <input placeholder="프리셋 이름" value={name} onChange={(e) => setName(e.target.value)} />
          <button onClick={() => { onSavePreset(name); setPicked(name.trim()); }} disabled={!name.trim()} title="현재 출력 설정과 음악 목록을 저장">저장</button>
        </div>
      </Group>

      <Group id="system" title="이 Mac" summary={sysSummary?.split(" — ")[0] ?? ""} defaultOpen={false}>
        {sysSummary && <div className="small dim">{sysSummary}</div>}
        <button onClick={onApplyRecommend} title="이 Mac에 맞는 인코딩 방식으로 되돌림">추천 설정 적용</button>
        {tool && <div className="small dim" title={tool.path}>ffmpeg: {tool.bundled ? "앱에 포함됨" : "시스템 설치본 사용 중"}</div>}
        <button onClick={onOpenCheck} title="ffmpeg·하드웨어 인코딩·화질 분석·출력 폴더·알림을 실제로 시험">환경 점검…</button>
      </Group>
    </section>
  );
}
