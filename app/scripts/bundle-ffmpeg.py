#!/usr/bin/env python3
"""앱에 넣을 ffmpeg/ffprobe를 src-tauri/resources에 준비한다. 다운로드 없음.

1) 배포용 (권장): scripts/build-ffmpeg.sh 또는 CI(Build ffmpeg 워크플로)가 만든 LGPL 빌드를 넣는다.
   python3 scripts/bundle-ffmpeg.py --prebuilt dadumi-ffmpeg-<버전>-lgpl-arm64.tar.gz
   → 옆의 .sha256 파일(또는 --sha256)로 검증, 외부 라이브러리 없음 확인, 서명, verify-ffmpeg.sh 검사.
   결과: resources/bin/{ffmpeg,ffprobe}, resources/licenses/{LICENSE.md,BUILDINFO.txt}

2) 로컬 개발용: Homebrew에 설치된 ffmpeg와 의존 dylib를 복사하고 @loader_path로 경로를 바꾼 뒤 서명한다 (아래 SIGN_ID).
   python3 scripts/bundle-ffmpeg.py
   → GPL이고 이 Mac의 macOS 버전 이상에서만 동작하므로 배포에 쓰지 않는다.
   결과: resources/bin/{ffmpeg,ffprobe}, resources/lib/*.dylib
"""
import argparse, hashlib, os, re, shutil, subprocess, sys, tarfile, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src-tauri", "resources")
BIN, LIB, LIC = os.path.join(OUT, "bin"), os.path.join(OUT, "lib"), os.path.join(OUT, "licenses")


def run(*a):
    subprocess.run(a, check=True, capture_output=True)


# APPLE_SIGNING_IDENTITY(인증서 이름 또는 SHA-1)가 있으면 그 인증서로, 없으면 ad-hoc으로 서명한다.
# tauri build도 같은 환경변수로 앱을 서명하므로, 앱과 번들 ffmpeg가 같은 인증서로 서명된다.
SIGN_ID = os.environ.get("APPLE_SIGNING_IDENTITY") or "-"


def sign(path, release=False):
    """release: 배포용(--prebuilt)을 인증서로 서명할 때는 공증 조건(hardened runtime, 보안 타임스탬프)을 맞춘다.
    로컬 개발용 Homebrew 복사본은 그대로 둔다 (dylib가 많아 타임스탬프 서버를 매번 부르면 느림)."""
    extra = ["--options", "runtime", "--timestamp"] if release and SIGN_ID != "-" else []
    run("codesign", "-f", *extra, "-s", SIGN_ID, path)


def deps(path):
    lines = subprocess.run(["otool", "-L", path], capture_output=True, text=True, check=True).stdout.splitlines()[1:]
    return [m.group(1) for l in lines if (m := re.match(r"\s+(\S+) \(", l))]


def is_system(d):
    return d.startswith("/System/") or d.startswith("/usr/lib/")


def reset_out():
    shutil.rmtree(OUT, ignore_errors=True)
    for d in (BIN, LIB, LIC):
        os.makedirs(d)


def prebuilt(archive, sha256):
    if not sha256:
        side = archive + ".sha256"
        if not os.path.exists(side):
            sys.exit(f"체크섬이 없습니다: {side} 파일을 두거나 --sha256 을 지정하세요")
        sha256 = open(side).read().split()[0]
    h = hashlib.sha256(open(archive, "rb").read()).hexdigest()
    if h != sha256.lower():
        sys.exit(f"체크섬 불일치: {h} != {sha256}")

    with tempfile.TemporaryDirectory() as tmp:
        with tarfile.open(archive) as t:
            t.extractall(tmp, filter="data")  # 압축 밖 경로·링크 차단
        tops = [n for n in os.listdir(tmp) if not n.startswith("._")]  # macOS tar의 확장 속성 파일 무시
        if len(tops) != 1:
            sys.exit(f"예상한 압축 구조가 아닙니다: {tops}")
        root = os.path.join(tmp, tops[0])
        reset_out()
        for n in ("ffmpeg", "ffprobe"):
            src = os.path.join(root, "bin", n)
            if not os.path.isfile(src):
                sys.exit(f"{n} 가 압축 안에 없습니다")
            dst = os.path.join(BIN, n)
            shutil.copy2(src, dst)
            os.chmod(dst, 0o755)
        for f in ("LICENSE.md", "BUILDINFO.txt"):
            src = os.path.join(root, f)
            if not os.path.isfile(src):
                sys.exit(f"{f} 가 압축 안에 없습니다 (LGPL 배포에는 라이선스 동봉이 필요)")
            shutil.copy2(src, os.path.join(LIC, f))

    bad = [(n, d) for n in ("ffmpeg", "ffprobe") for d in deps(os.path.join(BIN, n)) if not is_system(d)]
    if bad:
        sys.exit(f"외부 라이브러리를 참조합니다: {bad}")
    for n in ("ffmpeg", "ffprobe"):
        sign(os.path.join(BIN, n), release=True)
    r = subprocess.run([os.path.join(ROOT, "scripts", "verify-ffmpeg.sh"), BIN])
    if r.returncode != 0:
        sys.exit("검사 실패 (위 결과 참고)")
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f"OK: 배포용 ffmpeg, 총 {size / 1e6:.0f}MB → {OUT}")


def homebrew():
    srcs = {}
    for n in ("ffmpeg", "ffprobe"):
        p = shutil.which(n)
        if not p:
            sys.exit(f"{n} 를 찾을 수 없습니다")
        srcs[n] = os.path.realpath(p)

    reset_out()
    with open(os.path.join(LIC, "README.txt"), "w") as f:
        f.write("로컬 개발용: Homebrew ffmpeg(GPL) 복사본. 배포 빌드에는 bundle-ffmpeg.py --prebuilt 로 LGPL 빌드를 넣을 것.\n")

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
        sign(p)

    # 외부 경로가 남아 있지 않은지 검증
    bad = []
    for p in [os.path.join(LIB, f) for f in os.listdir(LIB)] + [os.path.join(BIN, n) for n in srcs]:
        bad += [(os.path.basename(p), d) for d in deps(p) if d.startswith("/opt/") or d.startswith("/usr/local/")]
    if bad:
        sys.exit(f"외부 경로가 남음: {bad}")
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f"OK (로컬 개발용, GPL): {len(libs)}개 라이브러리, 총 {size / 1e6:.0f}MB → {OUT}")


def main():
    ap = argparse.ArgumentParser(description="앱에 넣을 ffmpeg 준비")
    ap.add_argument("--prebuilt", metavar="TAR_GZ", help="build-ffmpeg.sh/CI가 만든 배포용 압축 파일")
    ap.add_argument("--sha256", help="압축 파일의 SHA-256 (없으면 옆의 .sha256 파일 사용)")
    a = ap.parse_args()
    if a.prebuilt:
        prebuilt(os.path.abspath(a.prebuilt), a.sha256)
    else:
        homebrew()


main()
