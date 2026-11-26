#!/usr/bin/env python3
"""로컬(Homebrew)에 설치된 ffmpeg/ffprobe와 의존 dylib를 src-tauri/resources에 복사하고
@loader_path 기준으로 경로를 다시 연결한 뒤 ad-hoc 서명한다. 다운로드 없음.

사용: python3 scripts/bundle-ffmpeg.py
결과: src-tauri/resources/bin/{ffmpeg,ffprobe}, src-tauri/resources/lib/*.dylib
"""
import os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src-tauri", "resources")
BIN, LIB = os.path.join(OUT, "bin"), os.path.join(OUT, "lib")


def run(*a):
    subprocess.run(a, check=True, capture_output=True)


def deps(path):
    lines = subprocess.run(["otool", "-L", path], capture_output=True, text=True, check=True).stdout.splitlines()[1:]
    return [m.group(1) for l in lines if (m := re.match(r"\s+(\S+) \(", l))]


def is_system(d):
    return d.startswith("/System/") or d.startswith("/usr/lib/")


def main():
    srcs = {}
    for n in ("ffmpeg", "ffprobe"):
        p = shutil.which(n)
        if not p:
            sys.exit(f"{n} 를 찾을 수 없습니다")
        srcs[n] = os.path.realpath(p)

    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(BIN)
    os.makedirs(LIB)

    libs = {}  # 참조된 install name -> 복사된 파일명
    todo = list(srcs.values())
    seen = set()
    while todo:
        p = todo.pop()
        for d in deps(p):
            if is_system(d) or d.startswith("@"):
                continue
            real = os.path.realpath(d)
            libs[d] = os.path.basename(real)  # 같은 라이브러리를 다른 경로명으로 참조해도 모두 연결
            if real in seen:
                continue
            seen.add(real)
            shutil.copy2(real, os.path.join(LIB, os.path.basename(real)))
            todo.append(real)

    def relink(path, prefix):
        for d in deps(path):
            if d in libs:
                run("install_name_tool", "-change", d, f"{prefix}/{libs[d]}", path)

    for n, src in srcs.items():
        dst = os.path.join(BIN, n)
        shutil.copy2(src, dst)
        os.chmod(dst, 0o755)
        relink(dst, "@loader_path/../lib")
    for f in os.listdir(LIB):
        p = os.path.join(LIB, f)
        os.chmod(p, 0o755)
        run("install_name_tool", "-id", f"@loader_path/{f}", p)
        relink(p, "@loader_path")
    for p in [os.path.join(LIB, f) for f in os.listdir(LIB)] + [os.path.join(BIN, n) for n in srcs]:
        run("codesign", "-f", "-s", "-", p)

    # 외부 경로가 남아 있지 않은지 검증
    bad = []
    for p in [os.path.join(LIB, f) for f in os.listdir(LIB)] + [os.path.join(BIN, n) for n in srcs]:
        bad += [(os.path.basename(p), d) for d in deps(p) if d.startswith("/opt/") or d.startswith("/usr/local/")]
    if bad:
        sys.exit(f"외부 경로가 남음: {bad}")
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f"OK: {len(libs)}개 라이브러리, 총 {size / 1e6:.0f}MB → {OUT}")


main()
