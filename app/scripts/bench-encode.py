#!/usr/bin/env python3
"""인코딩 병목 분해 벤치마크.

같은 원본을 단계별로 따로 돌려(읽기 / 디먹스 / 디코딩 / 변환 / 색 보정 / 인코딩 / 쓰기) 각 단계까지의
처리 속도(영상 초 / 실제 초)를 잰다. 단계를 하나 더할 때 속도가 크게 떨어지면 그 단계가 병목이다.

  python3 scripts/bench-encode.py --src /Volumes/Card/VID.mp4 --out ~/Movies --out /Volumes/NAS/out \\
      --ffmpeg path/to/ffmpeg --json bench.json --md bench.md

- 반복마다 원본의 다른 위치를 써서 디스크 캐시 효과를 줄인다 (자리가 모자라면 경고하고 다시 쓴다).
- 결과물은 남기지 않는다. --out 폴더에는 시험 파일을 잠깐 썼다가 지운다.
- Dadumi가 인코딩 중이면 서로 느려져 숫자가 틀리므로 실행하지 않는다 (--force로 무시).
"""
import argparse, fcntl, json, os, platform, statistics, subprocess, sys, tempfile, threading, time

F_NOCACHE = 48  # macOS: 이 파일 디스크립터는 캐시를 쓰지 않는다


def sh(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout.strip()


def volume_info(path):
    """경로가 있는 볼륨의 종류 (표에 적을 조건)"""
    p = os.path.abspath(path)
    while not os.path.ismount(p):
        p = os.path.dirname(p)
    fs = next((l.split("(")[1].split(",")[0] for l in sh("mount").splitlines() if f" on {p} (" in l), "?")
    info = {"mount": p, "fs": fs}
    if fs not in ("smbfs", "nfs", "afpfs", "webdav"):
        d = sh("diskutil", "info", p)
        get = lambda k: next((l.split(":", 1)[1].strip() for l in d.splitlines() if l.strip().startswith(k)), "")
        info.update(protocol=get("Protocol"), removable=get("Removable Media"), solid=get("Solid State"))
    return info


def describe(v):
    if "protocol" not in v:
        return f"네트워크({v['fs']})"
    kind = "외장" if v["protocol"] not in ("Apple Fabric", "PCI-Express", "NVMe") else "내장"
    return f"{kind} {v['protocol']}{' 이동식' if v.get('removable') == 'Removable' else ''} {v['fs']}"


class Slots:
    """원본을 len초 조각으로 나눠 아직 안 쓴 자리를 내준다 (동시 실행은 서로 멀리 떨어진 자리)."""

    def __init__(self, duration, length):
        self.stride = length + 2
        self.n = max(1, int((duration - 4) // self.stride))
        self.free = list(range(self.n))
        self.wrapped = False

    def take(self, k=1):
        out = []
        for j in range(k):
            if not self.free:
                self.free = list(range(self.n))
                self.wrapped = True
            want = (self.free[0] + j * self.n // k) % self.n if out else self.free[0]
            s = min(self.free, key=lambda x: abs(x - want))
            self.free.remove(s)
            out.append(2 + s * self.stride)
        return out


def run_ffmpeg(ff, runs):
    """ffmpeg 여러 개를 동시에 돌려 (걸린 시간, CPU 시간 합, 오류) 를 돌려준다."""
    t = time.perf_counter()
    ps = [subprocess.Popen([ff, "-hide_banner", "-v", "error", "-nostdin", "-y", *a], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE) for a in runs]
    cpu, err = 0.0, ""
    for p in ps:
        e = p.stderr.read().decode(errors="replace")
        _, status, ru = os.wait4(p.pid, 0)
        p.returncode = os.waitstatus_to_exitcode(status)
        cpu += ru.ru_utime + ru.ru_stime
        if p.returncode != 0:
            err = e.strip()[-300:] or f"exit {p.returncode}"
    return time.perf_counter() - t, cpu, err


def read_bytes(path, offsets, block, total, nocache):
    """offsets 위치들에서 동시에 total 바이트씩 block 단위로 읽는다 → MB/s 합"""
    got = [0] * len(offsets)

    def rd(i, off):
        fd = os.open(path, os.O_RDONLY)
        if nocache:
            fcntl.fcntl(fd, F_NOCACHE, 1)
        os.lseek(fd, off, 0)
        while got[i] < total:
            b = os.read(fd, block)
            if not b:
                break
            got[i] += len(b)
        os.close(fd)

    t = time.perf_counter()
    th = [threading.Thread(target=rd, args=(i, o)) for i, o in enumerate(offsets)]
    [x.start() for x in th]
    [x.join() for x in th]
    return sum(got) / (time.perf_counter() - t) / 1e6


def write_speed(d, mb=256):
    p = os.path.join(d, f".dadumi-bench-{os.getpid()}")
    buf = os.urandom(4 << 20)
    t = time.perf_counter()
    try:
        with open(p, "wb") as f:
            for _ in range(mb // 4):
                f.write(buf)
            f.flush()
            os.fsync(f.fileno())
        return mb / (time.perf_counter() - t)
    finally:
        if os.path.exists(p):
            os.remove(p)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True, help="원본 영상 파일")
    ap.add_argument("--out", action="append", default=[], help="쓰기 속도를 잴 출력 폴더 (여러 번 가능)")
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--len", type=float, default=10, help="측정 한 번에 쓰는 영상 길이(초)")
    ap.add_argument("--repeat", type=int, default=3)
    ap.add_argument("--only", default="", help="쉼표로 고른 단계만 (이름 앞부분 일치)")
    ap.add_argument("--no-raw", action="store_true", help="인코더만 재는 단계(임시 폴더에 약 4GB) 건너뛰기")
    ap.add_argument("--json")
    ap.add_argument("--md")
    ap.add_argument("--label", default="")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()

    # 실행 파일이 앱의 ffmpeg인 프로세스만 (--ffmpeg로 같은 경로를 넘긴 이 스크립트·caffeinate 자신은 빼려고 줄 앞에 고정)
    if not a.force and sh("pgrep", "-f", "^[^ ]*Dadumi.app/Contents/Resources/bin/ffmpeg"):
        sys.exit("Dadumi가 인코딩 중입니다. 끝난 뒤 다시 실행하세요 (--force로 무시).")
    ffprobe = os.path.join(os.path.dirname(a.ffmpeg), "ffprobe") if os.sep in a.ffmpeg else "ffprobe"
    meta = json.loads(sh(ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
                         "stream=codec_name,width,height,r_frame_rate,pix_fmt:format=duration,size", "-of", "json", a.src))
    st, fm = meta["streams"][0], meta["format"]
    dur, size = float(fm["duration"]), int(fm["size"])
    w, h, fps = st["width"], st["height"], st["r_frame_rate"]
    mb_per_sec = size / dur / 1e6
    L = a.len
    slots = Slots(dur, L)

    # 앱과 같은 필터 (core/buildCommand.ts normFilter, core/color.ts). 색 값은 실제 주행 영상의 표준/맑은 날 예.
    norm = f"scale={w}:{h}:force_original_aspect_ratio=decrease:out_range=limited,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p"
    std = "lutyuv=y=trunc(val*4030/4096)+7:u=trunc(val*4812/4096)-23:v=trunc(val*4812/4096)-23"
    # 맑은 날: 색차 평면 조회표 방식 (core/color.ts clearExtra, 강도 0.7). clear_old는 처음 방식(RGB 변환)으로 비교용
    clear = std + "," + (
        "extractplanes=y+u+v[cy][cu][cv];[cu]split=3[cu1][cu2][cu3];[cv]split=3[cv1][cv2][cv3];[cu1][cv1]lut2=c0='clip(128+(1+0.1575+0.0665*pow(max(0,((x-128)*0.80133+(y-128)*-0.59823)/max(1,hypot(x-128,y-128))),2.016))*((x-128)*cos((-0.11481*pow(max(0,((x-128)*0.63316+(y-128)*-0.77402)/max(1,hypot(x-128,y-128))),24)*clip((hypot(x-128,y-128)-22.625)/27.219,0,1)))-(y-128)*sin((-0.11481*pow(max(0,((x-128)*0.63316+(y-128)*-0.77402)/max(1,hypot(x-128,y-128))),24)*clip((hypot(x-128,y-128)-22.625)/27.219,0,1)))),16,240)'[cun];[cu2][cv2]lut2=c0='clip(128+(1+0.1575+0.0665*pow(max(0,((x-128)*0.80133+(y-128)*-0.59823)/max(1,hypot(x-128,y-128))),2.016))*((x-128)*sin((-0.11481*pow(max(0,((x-128)*0.63316+(y-128)*-0.77402)/max(1,hypot(x-128,y-128))),24)*clip((hypot(x-128,y-128)-22.625)/27.219,0,1)))+(y-128)*cos((-0.11481*pow(max(0,((x-128)*0.63316+(y-128)*-0.77402)/max(1,hypot(x-128,y-128))),24)*clip((hypot(x-128,y-128)-22.625)/27.219,0,1)))),16,240)'[cvn];[cu3][cv3]lut2=c0='clip(8*7.4116*pow(max(0,((x-128)*0.80133+(y-128)*-0.59823)/max(1,hypot(x-128,y-128))),2.016)*hypot(x-128,y-128)/100,0,255)',scale=iw*2:ih*2:flags=bilinear[cm];[cy][cm]lut2=c0='clip(x-y/8*(1+0.778*(x-128)/128),16,235)'[cyn];[cyn][cun][cvn]mergeplanes=0x001020:yuv420p"
    )
    clear_old = std + ",format=gbrp,huesaturation=saturation=0.35:intensity=-0.049:colors=c+b,vibrance=intensity=0.14,scale=out_color_matrix=bt709:out_range=limited,format=yuv420p"
    enc = ["-c:v", "hevc_videotoolbox", "-q:v", "50", "-profile:v", "main10", "-pix_fmt", "p010le", "-tag:v", "hvc1", "-prio_speed", "1"]
    null = ["-f", "null", "-"]
    hw = ["-hwaccel", "videotoolbox"]
    keep = [*hw, "-hwaccel_output_format", "videotoolbox_vld"]  # 푼 프레임을 메모리로 내려받지 않고 GPU에 둔다

    def inp_keep(pos):
        return [*keep, "-ss", f"{pos:.3f}", "-t", f"{L:.3f}", "-i", a.src, "-an"]

    def inp(pos, hwdec=True):
        return [*(hw if hwdec else []), "-ss", f"{pos:.3f}", "-t", f"{L:.3f}", "-i", a.src, "-an"]

    # (이름, 설명, 동시 수, 인자 만들기)
    stages = [
        ("demux", "읽기+디먹스 (ffmpeg, 디코딩 없음)", 1, lambda p: [*inp(p, False), "-map", "0:v", "-c", "copy", *null]),
        ("dec-cpu", "디코딩 (CPU)", 1, lambda p: [*inp(p, False), "-map", "0:v", *null]),
        ("dec-gpu", "디코딩 (GPU)", 1, lambda p: [*inp(p), "-map", "0:v", *null]),
        ("dec-keep", "디코딩 (GPU, 내려받기 없음)", 1, lambda p: [*inp_keep(p), "-map", "0:v", *null]),
        ("dec2-keep", "디코딩 (GPU, 내려받기 없음) 2개 동시", 2, lambda p: [*inp_keep(p), "-map", "0:v", *null]),
        ("dec4-keep", "디코딩 (GPU, 내려받기 없음) 4개 동시", 4, lambda p: [*inp_keep(p), "-map", "0:v", *null]),
        ("norm", "+ 크기·fps·형식 변환", 1, lambda p: [*inp(p), "-vf", norm, *null]),
        ("color-std", "+ 색 보정 표준", 1, lambda p: [*inp(p), "-vf", f"{norm},{std}", *null]),
        ("color-clear", "+ 색 보정 맑은 날", 1, lambda p: [*inp(p), "-vf", f"{norm},{clear}", *null]),
        ("full-none", "전체: 보정 없음 + 인코딩", 1, lambda p: [*inp(p), "-vf", norm, *enc, *null]),
        ("full-std", "전체: 표준 + 인코딩", 1, lambda p: [*inp(p), "-vf", f"{norm},{std}", *enc, *null]),
        ("full-clear", "전체: 맑은 날 + 인코딩", 1, lambda p: [*inp(p), "-vf", f"{norm},{clear}", *enc, *null]),
        ("par2-std", "표준, 2개 동시", 2, lambda p: [*inp(p), "-vf", f"{norm},{std}", *enc, *null]),
        ("par2-clear", "맑은 날, 2개 동시", 2, lambda p: [*inp(p), "-vf", f"{norm},{clear}", *enc, *null]),
        ("par3-std", "표준, 3개 동시", 3, lambda p: [*inp(p), "-vf", f"{norm},{std}", *enc, *null]),
        ("old-color-clear", "(비교) 처음 방식 맑은 날 색 보정", 1, lambda p: [*inp(p), "-vf", f"{norm},{clear_old}", *null]),
        ("old-full-clear", "(비교) 처음 방식 맑은 날 + 인코딩", 1, lambda p: [*inp(p), "-vf", f"{norm},{clear_old}", *enc, *null]),
        ("old-par2-clear", "(비교) 처음 방식 맑은 날, 2개 동시", 2, lambda p: [*inp(p), "-vf", f"{norm},{clear_old}", *enc, *null]),
    ]
    only = [x for x in a.only.split(",") if x]
    want = lambda name: not only or any(name.startswith(o) for o in only)
    rows, errors = [], []

    def record(name, desc, unit, vals, cpus=None):
        if not vals:
            return
        r = {"stage": name, "desc": desc, "unit": unit, "median": statistics.median(vals), "min": min(vals), "max": max(vals), "n": len(vals)}
        if cpus:
            r["cpu_per_video_sec"] = statistics.median(cpus)
        rows.append(r)
        cpu = f" · CPU {r['cpu_per_video_sec']:.1f}초/영상 1초" if cpus else ""
        print(f"  {desc:<34} {r['median']:7.2f} {unit} ({r['min']:.2f}~{r['max']:.2f}){cpu}", flush=True)

    print(f"원본: {a.src}\n  {st['codec_name']} {w}x{h} {fps} {st['pix_fmt']} · {dur:.0f}초 · {mb_per_sec:.1f}MB/영상 1초 · {describe(volume_info(a.src))}", flush=True)

    # 1) 읽기: 블록 크기, 캐시, 동시 수
    if want("read"):
        total = 128 << 20
        for block, bname in ((32 << 10, "32KB"), (1 << 20, "1MB")):
            for nocache in (False, True):
                for k in (1, 2):
                    vals = []
                    for _ in range(a.repeat):
                        offs = [min(size - total - 1, int(p / dur * size)) for p in slots.take(k)]
                        vals.append(read_bytes(a.src, offs, block, total, nocache))
                    record(f"read-{bname}-{'nocache' if nocache else 'cache'}-{k}", f"읽기 {bname} 단위, 캐시 {'끔' if nocache else '켬'}, {k}곳", "MB/s", vals)

    # 2) ffmpeg 단계
    for name, desc, k, mk in stages:
        if not want(name):
            continue
        vals, cpus = [], []
        for _ in range(a.repeat):
            wall, cpu, err = run_ffmpeg(a.ffmpeg, [mk(p) for p in slots.take(k)])
            if err:
                errors.append(f"{name}: {err}")
                break
            vals.append(L * k / wall)
            cpus.append(cpu / (L * k))
        record(name, desc, "배속", vals, cpus)

    # 3) 인코더만: 미리 풀어 둔 원본 프레임(임시 폴더의 raw 파일)을 인코딩
    if want("enc-raw") and not a.no_raw:
        raw_len = min(5.0, L)
        raw = os.path.join(tempfile.gettempdir(), f"dadumi-bench-{os.getpid()}.yuv")
        try:
            pos = slots.take(1)[0]
            _, _, err = run_ffmpeg(a.ffmpeg, [[*hw, "-ss", f"{pos:.3f}", "-t", f"{raw_len}", "-i", a.src, "-an", "-vf", norm, "-f", "rawvideo", raw]])
            if err:
                errors.append(f"enc-raw 준비: {err}")
            else:
                src = ["-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{w}x{h}", "-r", fps, "-i", raw]
                run_ffmpeg(a.ffmpeg, [[*src, "-c", "copy", *null]])  # 캐시에 올리기
                e8 = ["-c:v", "hevc_videotoolbox", "-q:v", "50", "-profile:v", "main", "-pix_fmt", "nv12", "-tag:v", "hvc1", "-prio_speed", "1"]
                h264 = ["-c:v", "h264_videotoolbox", "-q:v", "50", "-pix_fmt", "nv12", "-prio_speed", "1"]
                variants = [
                    ("enc-raw", "인코더만 (풀어 둔 프레임 → HEVC 10bit)", 1, enc),
                    ("enc-raw-x2", "인코더만, 2개 동시", 2, enc),
                    ("enc-raw-x3", "인코더만, 3개 동시", 3, enc),
                    ("enc-raw-nospeed", "인코더만, 속도 우선 끔", 1, [x for x in enc if x not in ("-prio_speed", "1")] ),
                    ("enc-raw-8bit", "인코더만, HEVC 8bit", 1, e8),
                    ("enc-raw-8bit-x2", "인코더만, HEVC 8bit 2개 동시", 2, e8),
                    ("enc-raw-h264", "인코더만, H.264", 1, h264),
                ]
                for name, desc, k, ea in variants:
                    vals, cpus = [], []
                    for _ in range(a.repeat):
                        wall, cpu, err = run_ffmpeg(a.ffmpeg, [[*src, *ea, *null]] * k)
                        if err:
                            errors.append(f"{name}: {err}")
                            break
                        vals.append(raw_len * k / wall)
                        cpus.append(cpu / (raw_len * k))
                    record(name, desc, "배속", vals, cpus)
        finally:
            if os.path.exists(raw):
                os.remove(raw)

    # 4) 쓰기: 출력 폴더마다 순차 쓰기, 실제 mp4 출력(faststart 포함)
    outs = {}
    for d in a.out:
        d = os.path.expanduser(d)
        v = volume_info(d)
        outs[d] = v
        if want("write"):
            vals = []
            for _ in range(a.repeat):
                try:
                    vals.append(write_speed(d))
                except OSError as e:
                    errors.append(f"write {d}: {e}")
                    break
            record(f"write:{d}", f"쓰기 256MB → {describe(v)}", "MB/s", vals)
        if want("out"):
            tmp = os.path.join(d, f".dadumi-bench-{os.getpid()}.mp4")
            vals, cpus = [], []
            try:
                for _ in range(a.repeat):
                    p = slots.take(1)[0]
                    wall, cpu, err = run_ffmpeg(a.ffmpeg, [[*inp(p), "-vf", f"{norm},{std}", *enc, "-movflags", "+faststart", "-f", "mp4", tmp]])
                    if err:
                        errors.append(f"out {d}: {err}")
                        break
                    vals.append(L / wall)
                    cpus.append(cpu / L)
            finally:
                if os.path.exists(tmp):
                    os.remove(tmp)
            record(f"out:{d}", f"전체: 표준 → mp4 ({describe(v)})", "배속", vals, cpus)

    result = {
        "label": a.label,
        "when": time.strftime("%Y-%m-%d %H:%M"),
        "machine": {"chip": sh("sysctl", "-n", "machdep.cpu.brand_string"), "cores": os.cpu_count(), "macos": platform.mac_ver()[0]},
        "ffmpeg": sh(a.ffmpeg, "-version").splitlines()[0] if sh(a.ffmpeg, "-version") else a.ffmpeg,
        "source": {"path": a.src, "codec": st["codec_name"], "size": f"{w}x{h}", "fps": fps, "mb_per_video_sec": round(mb_per_sec, 2), "volume": volume_info(a.src)},
        "outputs": outs,
        "len": L,
        "repeat": a.repeat,
        "slots_reused": slots.wrapped,
        "rows": rows,
        "errors": errors,
    }
    if slots.wrapped:
        print("  주의: 원본이 짧아 같은 위치를 다시 썼습니다 (디스크 캐시 영향 가능)")
    for e in errors:
        print("  오류:", e)
    if a.json:
        json.dump(result, open(a.json, "w"), ensure_ascii=False, indent=1)
    if a.md:
        with open(a.md, "w") as f:
            f.write(f"**{a.label or a.src}** · {result['machine']['chip']} · {describe(result['source']['volume'])} · {w}x{h} {fps} {st['codec_name']} · {mb_per_sec:.1f}MB/영상 1초 · {L:g}초 × {a.repeat}회\n\n")
            f.write("| 단계 | 중앙값 | 범위 | CPU (초/영상 1초) |\n|---|---|---|---|\n")
            for r in rows:
                extra = f" (= {r['median'] / mb_per_sec:.1f}배속 분량)" if r["unit"] == "MB/s" and r["stage"].startswith("read") else ""
                f.write(f"| {r['desc']} | {r['median']:.2f} {r['unit']}{extra} | {r['min']:.2f}~{r['max']:.2f} | {r.get('cpu_per_video_sec', 0):.1f} |\n" if "cpu_per_video_sec" in r
                        else f"| {r['desc']} | {r['median']:.2f} {r['unit']}{extra} | {r['min']:.2f}~{r['max']:.2f} | |\n")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
