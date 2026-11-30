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

5) APPLE_SIGNING_IDENTITY가 Developer ID Application 인증서면: dmg를 서명하고 Apple 공증을 받아(notarytool) 결과를 붙인다(stapler).
   공증 계정은 키체인에 저장한 프로필을 쓴다 (기본 이름 dadumi, --notary-profile 또는 DADUMI_NOTARY_PROFILE로 바꿈).
   한 번만:  xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <팀 ID>   (앱 암호를 물어봄)

서명:
- 인증서 없음: tauri.conf.json의 signingIdentity "-"(임시 서명)로 번들 전체를 서명. 받은 사람은 처음 한 번 "그래도 열기"가 필요.
- APPLE_SIGNING_IDENTITY=<Developer ID Application 인증서의 SHA-1 또는 이름>: Tauri(앱)와 bundle-ffmpeg.py(ffmpeg)가 그 인증서로,
  hardened runtime과 보안 타임스탬프를 넣어 서명하고 공증까지 한다. 받은 사람은 경고 없이 연다.
- Apple Development 인증서는 내 Mac 시험용이다 (다른 Mac에서는 Gatekeeper가 막는다).
"""
import argparse, glob, hashlib, json, os, plistlib, re, shutil, subprocess, sys, tempfile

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


def identity_line():
    """APPLE_SIGNING_IDENTITY가 가리키는 키체인 인증서 줄 (예: '"Developer ID Application: 이름 (팀)"'). 없으면 None"""
    want = os.environ.get("APPLE_SIGNING_IDENTITY")
    if not want or want == "-":
        return None
    for l in out("security", "find-identity", "-v", "-p", "codesigning").splitlines():
        m = re.match(r'\s*\d+\) ([0-9A-F]{40}) "(.*)"', l)
        if m and want in (m.group(1), m.group(2)):
            return m.group(2)
    sys.exit("키체인에서 APPLE_SIGNING_IDENTITY 인증서를 찾지 못했습니다 (security find-identity -v -p codesigning 으로 확인)")


def signed_info(path):
    """codesign -dvv 결과: (서명자, hardened runtime 여부, 보안 타임스탬프 여부)"""
    t = subprocess.run(["codesign", "-dvv", path], capture_output=True, text=True).stderr
    who = re.search(r"^Authority=(.*)$", t, re.M)
    flags = re.search(r"flags=0x[0-9a-f]+\(([^)]*)\)", t)
    return (who.group(1) if who else None, bool(flags and "runtime" in flags.group(1)), "Timestamp=" in t)


def notary_ready(profile):
    r = subprocess.run(["xcrun", "notarytool", "history", "--keychain-profile", profile], capture_output=True, text=True)
    return r.returncode == 0


def notarize(dmg, identity, profile):
    """dmg 서명 → 공증 제출(끝날 때까지 기다림) → 결과 붙이기 → Gatekeeper 확인. 실패하면 Apple의 기록을 보여 주고 끝낸다."""
    run("codesign", "--force", "--timestamp", "-s", os.environ["APPLE_SIGNING_IDENTITY"], dmg)
    print(f"공증 제출 중 ({identity}). 보통 몇 분 걸립니다", flush=True)
    r = subprocess.run(["xcrun", "notarytool", "submit", dmg, "--keychain-profile", profile, "--wait", "--output-format", "json"],
                       capture_output=True, text=True)
    try:
        res = json.loads(r.stdout)
    except ValueError:
        sys.exit(f"공증 제출 실패:\n{r.stdout}{r.stderr}")
    if res.get("status") != "Accepted":
        log = out("xcrun", "notarytool", "log", res.get("id", ""), "--keychain-profile", profile)
        sys.exit(f"공증 거절 ({res.get('status')}): {res.get('message')}\n{log}")
    run("xcrun", "stapler", "staple", dmg)
    run("xcrun", "stapler", "validate", dmg)
    g = subprocess.run(["spctl", "-a", "-t", "open", "--context", "context:primary-signature", "-vv", dmg], capture_output=True, text=True)
    if g.returncode != 0 or "Notarized Developer ID" not in g.stderr:
        sys.exit(f"공증은 됐지만 Gatekeeper 확인 실패:\n{g.stderr}")
    return res.get("id")


def minos(path):
    m = re.search(r"minos (\d+)\.(\d+)", out("vtool", "-show-build", path))
    return (int(m.group(1)), int(m.group(2))) if m else None


def check(app, devid=False):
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
    if devid:
        # 공증 조건: 앱 안의 모든 실행 파일이 같은 Developer ID로, hardened runtime과 보안 타임스탬프를 넣어 서명돼 있어야 한다
        for p in (app, os.path.join(res, "bin", "ffmpeg"), os.path.join(res, "bin", "ffprobe")):
            who, runtime, stamp = signed_info(p)
            name = os.path.relpath(p, os.path.dirname(app))
            if not who or not who.startswith("Developer ID Application"):
                problems.append(f"{name}: Developer ID로 서명되지 않음 ({who})")
            if not runtime:
                problems.append(f"{name}: hardened runtime 없음")
            if not stamp:
                problems.append(f"{name}: 보안 타임스탬프 없음")
    info = plistlib.load(open(os.path.join(app, "Contents", "Info.plist"), "rb"))
    if info.get("LSMinimumSystemVersion") != "13.0":
        problems.append(f"LSMinimumSystemVersion = {info.get('LSMinimumSystemVersion')}")
    return info, problems


def main():
    ap = argparse.ArgumentParser(description="배포용 앱·dmg 만들기와 검사 (Developer ID면 공증까지)")
    ap.add_argument("--prebuilt", metavar="TAR_GZ", help=f"LGPL ffmpeg 압축 파일 (없으면 릴리스 {FFMPEG_TAG}에서 받음)")
    ap.add_argument("--sha256", help="압축 파일의 SHA-256 (없으면 옆의 .sha256 파일 사용)")
    ap.add_argument("--notary-profile", default=os.environ.get("DADUMI_NOTARY_PROFILE", "dadumi"),
                    help="notarytool store-credentials로 저장한 키체인 프로필 이름 (기본 dadumi)")
    ap.add_argument("--no-notarize", action="store_true", help="Developer ID여도 공증하지 않음 (서명만 시험할 때)")
    a = ap.parse_args()

    identity = identity_line()
    devid = bool(identity and identity.startswith("Developer ID Application"))
    notarizing = devid and not a.no_notarize
    if identity and not devid:
        print(f"주의: {identity} — 개발용 인증서라 다른 Mac에서는 Gatekeeper가 막습니다. 배포에는 Developer ID Application 인증서가 필요합니다")
    # 빌드 전에 공증 계정부터 확인 (몇 분 빌드한 뒤에 실패하지 않게)
    if notarizing and not notary_ready(a.notary_profile):
        sys.exit(f"키체인에 공증 프로필 '{a.notary_profile}'이 없습니다. 한 번만 실행하세요 (앱 암호를 물어봄):\n"
                 f"  xcrun notarytool store-credentials {a.notary_profile} --apple-id <Apple ID> --team-id <팀 ID>")

    with tempfile.TemporaryDirectory() as tmp:
        prebuilt = os.path.abspath(a.prebuilt) if a.prebuilt else fetch_prebuilt(tmp)
        build(prebuilt, a.sha256)

    app = os.path.join(BUNDLE, "macos", "Dadumi.app")
    dmgs = glob.glob(os.path.join(BUNDLE, "dmg", "*.dmg"))
    info, problems = check(app, devid)
    if not dmgs:
        problems.append("dmg가 없음")
    print()
    if problems:
        print("배포하면 안 됩니다:")
        for p in problems:
            print("  ✗", p)
        sys.exit(1)
    dmg = max(dmgs, key=os.path.getmtime)
    submission = notarize(dmg, identity, a.notary_profile) if notarizing else None
    digest = hashlib.sha256(open(dmg, "rb").read()).hexdigest()
    print()
    print(f"✓ Dadumi {info.get('CFBundleShortVersionString')} ({info.get('CFBundleVersion')}), 서명: {identity or '임시(ad-hoc)'}")
    print(f"✓ {dmg}")
    print(f"  sha256 {digest}  ({os.path.getsize(dmg) / 1e6:.0f}MB)")
    if submission:
        print(f"✓ 공증 완료, dmg에 결과를 붙였습니다 (제출 ID {submission}). 받은 사람은 경고 없이 엽니다")
    elif devid:
        print("  공증하지 않았습니다 (--no-notarize). 이 dmg는 배포하지 마세요")
    else:
        print("  공증 전이므로 받은 사람은 처음 한 번 시스템 설정 > 개인정보 보호 및 보안 > '그래도 열기'가 필요합니다")


if __name__ == "__main__":
    main()
