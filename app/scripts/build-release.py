#!/usr/bin/env python3
"""배포용(GitHub 릴리스) 앱과 dmg를 만들고 배포해도 되는지 검사한다.

    pnpm build:release                      # 릴리스 ffmpeg-9.0.2-1의 LGPL ffmpeg를 gh로 받아서
    pnpm build:release --prebuilt <tar.gz>  # 이미 받은 압축 파일로 (옆에 .sha256 필요)

하는 일
1) 지금 src-tauri/resources(보통 로컬 개발용 Homebrew ffmpeg)를 잠시 옮겨 두고, LGPL ffmpeg를 넣는다 (bundle-ffmpeg.py --prebuilt).
2) 개발 빌드와 다른 폴더(src-tauri/target/dist)에 앱과 dmg를 만든다. 실행 중인 개발 빌드를 덮어쓰지 않는다.
   CI=true: dmg를 만들 때 Finder 창 꾸미기(AppleScript)를 건너뛴다 (권한이 없으면 dmg 만들기가 실패함).
3) 끝나면(실패해도) 원래 resources를 되돌린다.
4) 검사: 번들 서명이 온전한지, ffmpeg가 LGPL·시스템 라이브러리만 쓰는지, 최소 macOS 13인지, 라이선스가 들어 있는지.

서명: tauri.conf.json의 signingIdentity "-"(임시 서명)로 번들 전체를 서명한다.
APPLE_SIGNING_IDENTITY가 있으면 Tauri와 bundle-ffmpeg.py 둘 다 그 인증서를 쓴다 (Developer ID면 공증까지 이어서 할 수 있음).
"""
import argparse, glob, hashlib, os, plistlib, re, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAURI = os.path.join(ROOT, "src-tauri")
RES = os.path.join(TAURI, "resources")
TARGET = os.path.join(TAURI, "target", "dist")
BUNDLE = os.path.join(TARGET, "release", "bundle")
REPO = "pathcosmos/dadumi"
FFMPEG_TAG = "ffmpeg-9.0.2-1"
MIN_MACOS = (13, 0)


def run(*a, **kw):
    print("$", " ".join(a), flush=True)
    subprocess.run(a, check=True, **kw)


def out(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout


def fetch_prebuilt(tmp):
    run("gh", "release", "download", FFMPEG_TAG, "-R", REPO, "-p", "*.tar.gz", "-p", "*.tar.gz.sha256", "-D", tmp)
    found = glob.glob(os.path.join(tmp, "*.tar.gz"))
    if len(found) != 1:
        sys.exit(f"{FFMPEG_TAG} 릴리스에서 압축 파일을 하나로 찾지 못했습니다: {found}")
    return found[0]


def build(prebuilt, sha256):
    backup = tempfile.mkdtemp(prefix="dadumi-dev-resources-")
    moved = os.path.isdir(RES)
    if moved:
        shutil.move(RES, os.path.join(backup, "resources"))
    try:
        cmd = [sys.executable, os.path.join(ROOT, "scripts", "bundle-ffmpeg.py"), "--prebuilt", prebuilt]
        if sha256:
            cmd += ["--sha256", sha256]
        run(*cmd)
        env = dict(os.environ, CI="true", CARGO_TARGET_DIR=TARGET)
        run("pnpm", "tauri", "build", "--bundles", "app,dmg", cwd=ROOT, env=env)
    finally:
        shutil.rmtree(RES, ignore_errors=True)
        if moved:
            shutil.move(os.path.join(backup, "resources"), RES)
        shutil.rmtree(backup, ignore_errors=True)
        print("개발용 resources를 되돌렸습니다" if moved else "resources를 비웠습니다 (개발용은 pnpm bundle:ffmpeg)")


def minos(path):
    m = re.search(r"minos (\d+)\.(\d+)", out("vtool", "-show-build", path))
    return (int(m.group(1)), int(m.group(2))) if m else None


def check(app):
    problems = []
    r = subprocess.run(["codesign", "--verify", "--deep", "--strict", app], capture_output=True, text=True)
    if r.returncode != 0:
        problems.append(f"번들 서명이 온전하지 않음: {r.stderr.strip()}")
    res = os.path.join(app, "Contents", "Resources")
    lic = os.path.join(res, "licenses")
    for f in ("LICENSE.md", "BUILDINFO.txt"):
        if not os.path.isfile(os.path.join(lic, f)):
            problems.append(f"licenses/{f} 없음 (LGPL ffmpeg가 아님)")
    if os.path.exists(os.path.join(lic, "README.txt")) or os.path.isdir(os.path.join(res, "lib")):
        problems.append("로컬 개발용(GPL Homebrew) ffmpeg가 들어 있음")
    for n in ("ffmpeg", "ffprobe"):
        p = os.path.join(res, "bin", n)
        if not os.path.isfile(p):
            problems.append(f"bin/{n} 없음")
            continue
        libs = [l.split()[0] for l in out("otool", "-L", p).splitlines()[1:] if l.strip()]
        ext = [d for d in libs if not (d.startswith("/System/") or d.startswith("/usr/lib/"))]
        if ext:
            problems.append(f"{n}가 외부 라이브러리를 참조: {ext}")
        v = minos(p)
        if not v or v > MIN_MACOS:
            problems.append(f"{n}의 최소 macOS가 {v} (13.0 이하여야 함)")
        if "--enable-gpl" in out(p, "-hide_banner", "-buildconf"):
            problems.append(f"{n}가 GPL 구성")
    info = plistlib.load(open(os.path.join(app, "Contents", "Info.plist"), "rb"))
    if info.get("LSMinimumSystemVersion") != "13.0":
        problems.append(f"LSMinimumSystemVersion = {info.get('LSMinimumSystemVersion')}")
    return info, problems


def main():
    ap = argparse.ArgumentParser(description="배포용 앱·dmg 만들기와 검사")
    ap.add_argument("--prebuilt", metavar="TAR_GZ", help=f"LGPL ffmpeg 압축 파일 (없으면 릴리스 {FFMPEG_TAG}에서 받음)")
    ap.add_argument("--sha256", help="압축 파일의 SHA-256 (없으면 옆의 .sha256 파일 사용)")
    a = ap.parse_args()

    with tempfile.TemporaryDirectory() as tmp:
        prebuilt = os.path.abspath(a.prebuilt) if a.prebuilt else fetch_prebuilt(tmp)
        build(prebuilt, a.sha256)

    app = os.path.join(BUNDLE, "macos", "Dadumi.app")
    dmgs = glob.glob(os.path.join(BUNDLE, "dmg", "*.dmg"))
    info, problems = check(app)
    if not dmgs:
        problems.append("dmg가 없음")
    print()
    if problems:
        print("배포하면 안 됩니다:")
        for p in problems:
            print("  ✗", p)
        sys.exit(1)
    dmg = max(dmgs, key=os.path.getmtime)
    digest = hashlib.sha256(open(dmg, "rb").read()).hexdigest()
    signer = re.search(r"^Authority=(.*)$", subprocess.run(["codesign", "-dvv", app], capture_output=True, text=True).stderr, re.M)
    print(f"✓ Dadumi {info.get('CFBundleShortVersionString')} ({info.get('CFBundleVersion')}), 서명: {signer.group(1) if signer else '임시(ad-hoc)'}")
    print(f"✓ {dmg}")
    print(f"  sha256 {digest}  ({os.path.getsize(dmg) / 1e6:.0f}MB)")
    if not signer or "Developer ID" not in signer.group(1):
        print("  공증 전이므로 받은 사람은 처음 한 번 시스템 설정 > 개인정보 보호 및 보안 > '그래도 열기'가 필요합니다")


if __name__ == "__main__":
    main()
