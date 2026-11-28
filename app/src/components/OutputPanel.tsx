import { useState } from "react";
import { basename, QUALITY_LEVELS, type EncodeMode, type QualityLevel, type UiSettings } from "../core/editor";
import { COLOR_STYLES, type ColorStyle } from "../core/color";
import type { Preset } from "../core/presets";
import { nameTokens } from "../core/naming";
import { useTranslation } from "react-i18next";
import type { VideoCodec } from "../core/project";
import type { Caps } from "../core/selfCheck";

const FPS = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
/** 코덱과 이름 키 (이름은 그릴 때 번역) */
const CODECS = [
  ["hevc_videotoolbox", "hevcHw"],
  ["h264_videotoolbox", "h264Hw"],
  ["libx265", "x265"],
  ["libx264", "x264"],
] as const satisfies readonly (readonly [VideoCodec, string])[];
const RES_LABEL: Record<string, string> = { "2160": "4K", "1080": "1080p", "720": "720p" };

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
  const { t } = useTranslation("output");
  const [name, setName] = useState("");
  const [picked, setPicked] = useState("");
  const codecOk = (c: VideoCodec) => !caps || { hevc_videotoolbox: caps.hwHevc, h264_videotoolbox: caps.hwH264, libx265: caps.x265, libx264: caps.x264 }[c];
  const autoOk = !caps || (caps.hwHevc && caps.vmaf);
  const softOk = !caps || caps.x265;
  const NA = t("panel.notAvailable");
  const modeLabel = (m: EncodeMode) => t(`panel.modes.${m}`);
  const set = <K extends keyof UiSettings>(k: K, v: UiSettings[K]) => onChange({ ...s, [k]: v });
  const short = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");
  const encSummary =
    s.encodeMode === "auto" ? `${modeLabel("auto")} · ${QUALITY_LEVELS[s.quality].short}` : `${modeLabel(s.encodeMode)} · ${s.videoBitrateMbps}Mbps`;
  const styleLabel = COLOR_STYLES.find((x) => x.id === (s.colorStyle ?? "auto"))?.label ?? "";
  const colorLabel = s.color === "auto" ? `${styleLabel} · ${Math.round((s.colorStrength ?? 0.7) * 100)}%` : s.color === "lut" ? "LUT" : t("panel.none");
  const vidSummary = `${s.resolution === "source" ? t("panel.summary.sourceRes") : RES_LABEL[s.resolution]} · ${s.fps === "source" ? t("panel.summary.sourceFps") : `${s.fps}fps`} · ${t("panel.summary.fade", { fadeIn: s.musicFadeInSec ?? 0, fadeOut: s.musicFadeOutSec })}`;

  return (
    <section className="output">
      <Group id="encode" title={t("panel.groups.encode")} summary={encSummary} defaultOpen>
        <label>{t("panel.method")}
          <select value={s.encodeMode} onChange={(e) => set("encodeMode", e.target.value as EncodeMode)}>
            <option value="auto" disabled={!autoOk}>{t("panel.encode.optAuto")}{autoOk ? "" : NA}</option>
            <option value="fixed">{modeLabel("fixed")}</option>
            {/* x265가 없는 ffmpeg(LGPL판)에서는 숨김. 지금 선택돼 있으면 사용 불가 표시로 남긴다 */}
            {(softOk || s.encodeMode === "software") && (
              <option value="software" disabled={!softOk}>{t("panel.encode.optSoftware")}{softOk ? "" : NA}</option>
            )}
          </select>
        </label>
        {s.encodeMode === "auto" && (
          <>
            <label>{t("panel.encode.quality")}
              <select value={s.quality} onChange={(e) => set("quality", e.target.value as QualityLevel)}>
                {(Object.keys(QUALITY_LEVELS) as QualityLevel[]).map((k) => <option key={k} value={k}>{QUALITY_LEVELS[k].label}</option>)}
              </select>
            </label>
            <div className="small dim">
              {t("panel.encode.autoHelp", { vmaf: QUALITY_LEVELS[s.quality].targetVmaf, cap: QUALITY_LEVELS[s.quality].capMbps })}
            </div>
          </>
        )}
        {s.encodeMode === "fixed" && (
          <label>{t("panel.encode.codec")}
            <select value={s.codec} onChange={(e) => set("codec", e.target.value as VideoCodec)}>
              {CODECS.filter(([v]) => codecOk(v) || v === s.codec).map(([v, n]) => <option key={v} value={v} disabled={!codecOk(v)}>{t(`panel.codecs.${n}`)}{codecOk(v) ? "" : NA}</option>)}
            </select>
          </label>
        )}
        {s.encodeMode !== "auto" && (
          <label>{t("panel.encode.bitrate")}
            <input type="number" min={1} max={500} value={s.videoBitrateMbps} onChange={(e) => set("videoBitrateMbps", Math.max(1, Number(e.target.value) || 1))} />
          </label>
        )}
        {s.encodeMode === "software" && <div className="small warn">{t("panel.encode.softwareWarn")}</div>}
      </Group>

      <Group id="video" title={t("panel.groups.video")} summary={vidSummary} defaultOpen>
        <div className="two">
          <label>{t("panel.video.resolution")}
            <select value={s.resolution} onChange={(e) => set("resolution", e.target.value as UiSettings["resolution"])}>
              <option value="source">{t("panel.video.sourceFirst")}</option>
              <option value="2160">{t("panel.video.res4k")}</option>
              <option value="1080">1080p</option>
              <option value="720">720p</option>
            </select>
          </label>
          <label>{t("panel.video.fps")}
            <select value={String(s.fps)} onChange={(e) => set("fps", e.target.value === "source" ? "source" : Number(e.target.value))}>
              <option value="source">{t("panel.video.sourceFirst")}</option>
              {FPS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
        </div>
        <div className="two">
          <label title={t("panel.video.fadeInTitle")}>{t("panel.video.fadeIn")}
            <input type="number" min={0} max={30} step={0.5} value={s.musicFadeInSec ?? 0} onChange={(e) => set("musicFadeInSec", Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label title={t("panel.video.fadeOutTitle")}>{t("panel.video.fadeOut")}
            <input type="number" min={0} max={30} step={0.5} value={s.musicFadeOutSec} onChange={(e) => set("musicFadeOutSec", Math.max(0, Number(e.target.value) || 0))} />
          </label>
        </div>
      </Group>

      <Group id="color" title={t("panel.groups.color")} summary={colorLabel} defaultOpen>
        <label>{t("panel.method")}
          <select value={s.color} onChange={(e) => set("color", e.target.value as UiSettings["color"])}>
            <option value="auto">{t("panel.color.optAuto")}</option>
            <option value="lut">{t("panel.color.optLut")}</option>
            <option value="none">{t("panel.none")}</option>
          </select>
        </label>
        {s.color === "auto" && (
          <>
            <label>{t("panel.color.style")}
              <select value={s.colorStyle ?? "auto"} onChange={(e) => set("colorStyle", e.target.value as ColorStyle)}>
                {COLOR_STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </label>
            <div className="small dim">{COLOR_STYLES.find((x) => x.id === (s.colorStyle ?? "auto"))?.desc}</div>
            <button onClick={onCompareColor} title={t("panel.color.compareTitle")}>{t("panel.color.compare")}</button>
            <label>{t("panel.color.strength", { pct: Math.round((s.colorStrength ?? 0.7) * 100) })}
              <input type="range" min={0} max={100} step={5} value={Math.round((s.colorStrength ?? 0.7) * 100)} onChange={(e) => set("colorStrength", Number(e.target.value) / 100)} />
            </label>
            <div className="small dim">{t("panel.color.autoHelp")}</div>
          </>
        )}
        {s.color === "lut" && (
          <>
            <div className="saveloc">
              <div className="row">
                <span className="mono small path" title={s.lutPath ?? ""}>{s.lutPath ? basename(s.lutPath) : t("panel.color.noLut")}</span>
                <button onClick={onPickLut}>{t("panel.color.pickLut")}</button>
              </div>
            </div>
            <div className="small dim">{t("panel.color.lutHelp")}</div>
          </>
        )}
      </Group>

      <Group id="save" title={t("panel.groups.save")} summary={s.askEachTime ? t("panel.save.askEachTime") : `${short(outDir)} · ${basename(namePreview)}`} defaultOpen>
        <div className="saveloc">
          <div className="row">
            <span className="mono small path" title={outDir}>{s.askEachTime ? t("panel.save.askEachTime") : short(outDir)}</span>
            <button onClick={onPickDir} disabled={s.askEachTime}>{t("panel.save.change")}</button>
            {s.outputDir && !s.askEachTime && <button onClick={() => set("outputDir", null)} title={t("panel.save.defaultTitle")}>{t("panel.save.default")}</button>}
          </div>
          <label className="small dim">{t("panel.save.nameRule")}
            <input value={s.nameRule} onChange={(e) => set("nameRule", e.target.value)} title={nameTokens().map(([k, d]) => `${k}  ${d}`).join("\n")} disabled={s.askEachTime} />
          </label>
          {!s.askEachTime && <div className="small dim">{t("panel.save.preview", { name: basename(namePreview) })}</div>}
          <label className="small check">
            <input type="checkbox" checked={s.askEachTime} onChange={(e) => set("askEachTime", e.target.checked)} />
            {t("panel.save.askEachTimeCheck")}
          </label>
        </div>
      </Group>

      <Group id="presets" title={t("panel.groups.presets")} summary={presets.length ? t("panel.presets.saved", { count: presets.length }) : t("panel.none")} defaultOpen={false}>
        <div className="presets">
          <select value={picked} onChange={(e) => { setPicked(e.target.value); if (e.target.value) { onLoadPreset(e.target.value); setName(e.target.value); } }}>
            <option value="">{t("panel.presets.load")}</option>
            {presets.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          </select>
          {picked && <button onClick={() => { onDeletePreset(picked); setPicked(""); }} title={t("panel.presets.deleteTitle")}>{t("panel.presets.delete")}</button>}
          <input placeholder={t("panel.presets.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} />
          <button onClick={() => { onSavePreset(name); setPicked(name.trim()); }} disabled={!name.trim()} title={t("panel.presets.saveTitle")}>{t("panel.presets.save")}</button>
        </div>
      </Group>

      <Group id="system" title={t("panel.groups.system")} summary={sysSummary?.split(" — ")[0] ?? ""} defaultOpen={false}>
        {sysSummary && <div className="small dim">{sysSummary}</div>}
        <button onClick={onApplyRecommend} title={t("panel.system.applyRecommendTitle")}>{t("panel.system.applyRecommend")}</button>
        {tool && <div className="small dim" title={tool.path}>ffmpeg: {tool.bundled ? t("panel.system.ffmpegBundled") : t("panel.system.ffmpegSystem")}</div>}
        <button onClick={onOpenCheck} title={t("panel.system.checkTitle")}>{t("panel.system.check")}</button>
      </Group>
    </section>
  );
}
