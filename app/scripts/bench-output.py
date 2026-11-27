#!/usr/bin/env python3
"""출력 마무리 방식 비교 벤치마크 (NAS·느린 디스크).

완성된 mp4(영상+음악)를 재인코딩 없이(-c copy) 출력 폴더로 다시 써서, 인코딩 뒤 마무리 방식별 시간을 잰다.
나눠 인코딩의 마지막 단계(이어 붙이며 출력에 쓰기)와 같은 쓰기 패턴이다.

  python3 scripts/bench-output.py --src big.mp4 --out /Volumes/NAS/dir --out ~/Movies --ffmpeg path/to/ffmpeg

방식
  end        색인(moov)을 파일 끝에 (앞으로 옮기지 않음, 기준값. 앱에서는 쓰지 않음)
  faststart  지금 방식: 끝까지 쓴 뒤 색인을 앞으로 옮기며 파일 전체를 다시 씀
  moovsize   색인 자리를 파일 앞에 미리 잡아 두고 그 자리에 씀 (다시 쓰지 않음)
  local      내장 디스크 임시 폴더에 faststart로 완성한 뒤 출력 폴더로 옮김

시험 파일(.dadumi-bench-*)은 끝나면 지운다. Dadumi가 인코딩 중이면 실행하지 않는다.
"""
import argparse, json, os, shutil, statistics, subprocess, sys, tempfile, time

sys.path.insert(0, os.path.dirname(__file__))
from mp4atoms import top_atoms, moov_first  # noqa: E402


def sh(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout.strip()


def probe(ffprobe, path):
    j = json.loads(sh(ffprobe, "-v", "error", "-show_entries", "stream=codec_type,nb_frames,duration:format=duration", "-of", "json", path))
    return {s["codec_type"]: (int(s.get("nb_frames", 0)), float(s.get("duration", 0))) for s in j["streams"]}, float(j["format"]["duration"])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", action="append", required=True)
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--repeat", type=int, default=3)
    ap.add_argument("--methods", default="end,faststart,moovsize,local")
    ap.add_argument("--moov-size", type=int, required=True, help="moovsize 방식에서 잡아 둘 색인 자리 (바이트)")
    ap.add_argument("--json")
    a = ap.parse_args()
    if sh("pgrep", "-f", "Dadumi.app/Contents/Resources/bin/ffmpeg"):
        sys.exit("Dadumi가 인코딩 중입니다. 끝난 뒤 다시 실행하세요.")
    ffprobe = os.path.join(os.path.dirname(a.ffmpeg), "ffprobe") if os.sep in a.ffmpeg else "ffprobe"
    if not os.path.exists(ffprobe):
        ffprobe = "ffprobe"
    ref_streams, _ = probe(ffprobe, a.src)
    size = os.path.getsize(a.src)
    print(f"원본 {a.src} · {size / 1e9:.2f}GB · {ref_streams}", flush=True)
    tmpdir = tempfile.gettempdir()
    base = [a.ffmpeg, "-hide_banner", "-v", "error", "-nostdin", "-y", "-i", a.src, "-map", "0", "-c", "copy"]
    results = []
    for out in a.out:
        out = os.path.expanduser(out)
        for m in a.methods.split(","):
            vals = []
            for r in range(a.repeat):
                dest = os.path.join(out, f".dadumi-bench-{os.getpid()}-{m}.mp4")
                local = os.path.join(tmpdir, f".dadumi-bench-{os.getpid()}-{m}.mp4")
                t = time.perf_counter()
                try:
                    if m == "end":
                        p = subprocess.run([*base, "-f", "mp4", dest], capture_output=True, text=True)
                    elif m == "faststart":
                        p = subprocess.run([*base, "-movflags", "+faststart", "-f", "mp4", dest], capture_output=True, text=True)
                    elif m == "moovsize":
                        p = subprocess.run([*base, "-moov_size", str(a.moov_size), "-f", "mp4", dest], capture_output=True, text=True)
                    elif m == "local":
                        p = subprocess.run([*base, "-movflags", "+faststart", "-f", "mp4", local], capture_output=True, text=True)
                        if p.returncode == 0:
                            shutil.copyfile(local, dest)
                    w = time.perf_counter() - t
                    if p.returncode != 0:
                        print(f"  {m} 실패: {p.stderr[-300:]}", flush=True)
                        break
                    atoms = [n for n, _, _ in top_atoms(dest)]
                    ok = moov_first(dest) or m == "end"
                    if r == 0:
                        st, fdur = probe(ffprobe, dest)
                        same = st == ref_streams
                        print(f"  {m}: 원자 순서 {atoms} · 색인 앞쪽 {moov_first(dest)} · 스트림 같음 {same}", flush=True)
                        if not same:
                            print(f"    원본 {ref_streams} / 결과 {st}")
                    vals.append(w)
                    print(f"  {os.path.basename(out) or out} {m} {r + 1}: {w:.1f}s ({size / 1e6 / w:.0f}MB/s){'' if ok else ' 색인 위치 이상'}", flush=True)
                finally:
                    for f in (dest, local):
                        if os.path.exists(f):
                            os.remove(f)
            if vals:
                results.append({"out": out, "method": m, "median": statistics.median(vals), "min": min(vals), "max": max(vals), "n": len(vals)})
    print("\n| 출력 | 방식 | 중앙값(초) | 범위 |\n|---|---|---|---|")
    for r in results:
        print(f"| {r['out']} | {r['method']} | {r['median']:.1f} | {r['min']:.1f}~{r['max']:.1f} |")
    if a.json:
        json.dump({"src": a.src, "size": size, "results": results}, open(a.json, "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
