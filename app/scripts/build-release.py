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

7) 마지막에 스모크: 만든 앱을 실제로 띄워(임시 HOME) self_check를 돌리고, 로그에 PANIC·비정상 종료 기록이 없는지,
   SIGTERM 뒤 running.lock이 지워지는지, 다시 띄워도 "정상 종료되지 않았음"이 없는지 확인한다. 서명·공증과 무관하게 돈다.
     pnpm build:release --no-smoke              # 스모크 건너뛰기
     python3 scripts/build-release.py --smoke-only [Dadumi.app]   # 빌드 없이 이미 만든 앱만 스모크

6) 공증까지 하면 자동 업데이트용 파일도 만든다 (release/bundle/updater/):
   앱을 따로 공증해 결과를 붙이고(stapler) → Dadumi_<버전>_aarch64.app.tar.gz → Tauri 업데이트 키로 서명(.sig) → latest.json.
   설치된 앱은 GitHub 최신 릴리스의 latest.json을 보고 새 버전을 받는다 (tauri.conf.json plugins.updater).
   업데이트 키(Apple 인증서와 별개): 기본 ~/.tauri/dadumi-updater.key (--updater-key 또는 DADUMI_UPDATER_KEY로 바꿈).
   키 암호: TAURI_SIGNING_PRIVATE_KEY_PASSWORD → 키체인 항목 dadumi-updater → 없으면 물어봄.
   릴리스 노트(docs/release-notes/v<버전>.md)의 언어별 요약·바뀐 점을 latest.json에 넣어 앱의 업데이트 창에 보여 준다.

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
NOTES_DIR = os.path.join(os.path.dirname(ROOT), "docs", "release-notes")
UPDATER_DIR = os.path.join(BUNDLE, "updater")
UPDATER_PLATFORM = "darwin-aarch64"
DEFAULT_UPDATER_KEY = os.path.expanduser("~/.tauri/dadumi-updater.key")
# 릴리스 노트의 언어 이름(## 제목, <summary>) → 앱 언어 코드 (src/i18n/index.ts의 LANGUAGES와 같다)
NOTE_LANGS = {
    "English": "en", "한국어": "ko", "日本語": "ja", "简体中文": "zh-Hans", "繁體中文": "zh-Hant", "Español": "es",
    "Français": "fr", "Deutsch": "de", "Português (Brasil)": "pt-BR", "Italiano": "it", "Русский": "ru", "Polski": "pl",
    "Nederlands": "nl", "Tiếng Việt": "vi", "ไทย": "th", "Bahasa Indonesia": "id",
}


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


# ───────── 자동 업데이트 파일 ─────────

def updater_pubkey():
    """tauri.conf.json의 업데이트 공개 키 (없으면 None)"""
    conf = json.load(open(os.path.join(TAURI, "tauri.conf.json")))
    return (conf.get("plugins", {}).get("updater", {}) or {}).get("pubkey") or None


def minisign_key_id(b64_text):
    """minisign 공개 키·서명(Tauri는 전체를 base64로 한 번 더 감싼다)의 키 ID (8바이트 hex)"""
    import base64
    lines = base64.b64decode(b64_text).decode().splitlines()
    return base64.b64decode(lines[1])[2:10].hex().upper()


def updater_password():
    """업데이트 키 암호: 환경변수 → 키체인(dadumi-updater) → 물어봄. 빈 문자열이면 암호 없는 키"""
    pw = os.environ.get("TAURI_SIGNING_PRIVATE_KEY_PASSWORD")
    if pw is not None:
        return pw
    r = subprocess.run(["security", "find-generic-password", "-s", "dadumi-updater", "-w"], capture_output=True, text=True)
    if r.returncode == 0:
        return r.stdout.rstrip("\n")
    import getpass
    return getpass.getpass("업데이트 키 암호: ")


def sign_update(path, key, password, version):
    """Tauri 업데이트 키로 서명 → path.sig. 서명에 버전을 넣는다 (requireSignedVersion)"""
    env = dict(os.environ, TAURI_SIGNING_PRIVATE_KEY_PASSWORD=password)
    env.pop("TAURI_SIGNING_PRIVATE_KEY", None)
    r = subprocess.run(["pnpm", "tauri", "signer", "sign", "-f", key, "--app-version", version, path],
                       cwd=ROOT, env=env, capture_output=True, text=True)
    sig = path + ".sig"
    if r.returncode != 0 or not os.path.isfile(sig):
        sys.exit(f"업데이트 서명 실패 (키 {key}, 암호 확인):\n{r.stdout}{r.stderr}")
    return open(sig).read().strip()


def check_updater_key(key, password, pubkey):
    """빌드 전에: 키·암호로 서명이 되는지, 그 키가 앱에 넣은 공개 키와 짝인지"""
    with tempfile.TemporaryDirectory() as tmp:
        probe = os.path.join(tmp, "probe")
        open(probe, "w").write("dadumi")
        sig = sign_update(probe, key, password, "0.0.0")
    if minisign_key_id(sig) != minisign_key_id(pubkey):
        sys.exit(f"업데이트 키({minisign_key_id(sig)})가 tauri.conf.json의 공개 키({minisign_key_id(pubkey)})와 짝이 아닙니다.\n"
                 "이 키로 서명한 업데이트는 설치된 앱이 거절합니다")


def notarize_app(app, identity, profile):
    """업데이트로 받는 앱은 dmg 없이 설치되므로 앱 자체를 공증하고 결과를 붙인다"""
    with tempfile.TemporaryDirectory() as tmp:
        z = os.path.join(tmp, "Dadumi.zip")
        run("ditto", "-c", "-k", "--keepParent", app, z)
        print(f"앱 공증 제출 중 ({identity})", flush=True)
        r = subprocess.run(["xcrun", "notarytool", "submit", z, "--keychain-profile", profile, "--wait", "--output-format", "json"],
                           capture_output=True, text=True)
    try:
        res = json.loads(r.stdout)
    except ValueError:
        sys.exit(f"앱 공증 제출 실패:\n{r.stdout}{r.stderr}")
    if res.get("status") != "Accepted":
        log = out("xcrun", "notarytool", "log", res.get("id", ""), "--keychain-profile", profile)
        sys.exit(f"앱 공증 거절 ({res.get('status')}): {res.get('message')}\n{log}")
    run("xcrun", "stapler", "staple", app)
    run("xcrun", "stapler", "validate", app)
    return res.get("id")


def release_notes(version):
    """docs/release-notes/v<버전>.md → {언어 코드: 한 줄 요약 + 바뀐 점}. 설치·요구 사항 부분은 뺀다"""
    path = os.path.join(NOTES_DIR, f"v{version}.md")
    if not os.path.isfile(path):
        return {}
    notes, lang, buf = {}, None, []

    def flush():
        if lang:
            keep, heads = [], 0
            for l in buf:
                # 굵은 글씨만 있는 줄이 소제목(바뀐 점 → 설치 → …): 두 번째 소제목(설치)부터는 넣지 않는다
                if re.fullmatch(r"\*\*[^*]+\*\*", l.strip()):
                    heads += 1
                    if heads >= 2:
                        break
                keep.append(l)
            text = "\n".join(keep).strip()
            if text:
                notes[lang] = text

    for l in open(path, encoding="utf-8").read().splitlines():
        m = re.fullmatch(r"## (.+)", l.strip()) or re.fullmatch(r"<summary><b>(.+)</b></summary>", l.strip())
        if m or l.strip() in ("</details>", "---"):
            flush()
            lang, buf = (NOTE_LANGS.get(m.group(1).strip()) if m else None), []
        elif lang:
            buf.append(l)
    flush()
    return notes


def updater_files(app, version, key, password, pubkey):
    """업데이트용 tar.gz·.sig·latest.json을 UPDATER_DIR에 만든다"""
    import datetime, tarfile
    shutil.rmtree(UPDATER_DIR, ignore_errors=True)
    os.makedirs(UPDATER_DIR)
    name = f"Dadumi_{version}_aarch64.app.tar.gz"
    tgz = os.path.join(UPDATER_DIR, name)

    def clean(ti):
        ti.uid = ti.gid = 0
        ti.uname = ti.gname = ""
        return ti

    # 맨 위에 Dadumi.app 하나 (업데이터가 첫 경로 요소를 떼고 앱 자리에 푼다)
    with tarfile.open(tgz, "w:gz", format=tarfile.PAX_FORMAT) as t:
        t.add(app, arcname="Dadumi.app", filter=clean)
    sig = sign_update(tgz, key, password, version)
    if minisign_key_id(sig) != minisign_key_id(pubkey):
        sys.exit("업데이트 서명 키가 앱의 공개 키와 다릅니다")
    notes = release_notes(version)
    if not notes:
        print(f"주의: {NOTES_DIR}/v{version}.md 가 없어 업데이트 창에 바뀐 점이 나오지 않습니다")
    elif len(notes) != len(NOTE_LANGS):
        print(f"주의: 릴리스 노트에서 {len(notes)}개 언어만 찾았습니다: {sorted(notes)}")
    manifest = {
        "version": version,
        "notes": notes.get("en", ""),
        "notes_i18n": notes,
        "pub_date": datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "platforms": {UPDATER_PLATFORM: {"signature": sig, "url": f"https://github.com/{REPO}/releases/download/v{version}/{name}"}},
    }
    latest = os.path.join(UPDATER_DIR, "latest.json")
    with open(latest, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return [tgz, tgz + ".sig", latest]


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


# ───────── 스모크: 만든 앱을 실제로 띄워 본다 ─────────

LOG_SUB = os.path.join("Library", "Logs", "com.pathcosmos.dadumi")


def _read(path):
    try:
        return open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return ""


def _launch(exe, home, sock, tag, timeout, want_self_check):
    """앱을 띄우고 시작(·self_check) 기록이 나올 때까지 기다린 뒤 SIGTERM으로 끝낸다. (결과 dict)"""
    import signal, time
    logdir = os.path.join(home, LOG_SUB)
    logf = os.path.join(logdir, "dadumi.log")
    lock = os.path.join(logdir, "running.lock")
    before = len(_read(logf))
    env = dict(os.environ, HOME=home, DADUMI_MCP_SOCKET=sock)
    p = subprocess.Popen([exe], env=env, stdout=open(os.path.join(home, f"{tag}.out"), "w"), stderr=subprocess.STDOUT)
    r = {"tag": tag, "pid": p.pid, "died_early": False, "lock_while_running": False, "self_check": None}
    key = "self_check" if want_self_check else "시작 v"
    t0 = time.time()
    while time.time() - t0 < timeout:
        if p.poll() is not None:
            r["died_early"] = True
            break
        r["lock_while_running"] = r["lock_while_running"] or os.path.exists(lock)
        new = _read(logf)[before:]
        if key in new and (not want_self_check or "self_check" in new):
            break
        time.sleep(0.5)
    r["startup_s"] = round(time.time() - t0, 1)
    if not r["died_early"]:
        time.sleep(1)  # 시작 직후 기록이 마저 쓰이게
        r["lock_while_running"] = r["lock_while_running"] or os.path.exists(lock)
        p.send_signal(signal.SIGTERM)
        try:
            p.wait(timeout=20)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
            r["hung_on_term"] = True
    r["exit"] = p.returncode
    r["lock_removed"] = not os.path.exists(lock)
    r["log"] = _read(logf)[before:]
    return r


def smoke(app, timeout=120):
    """만든 앱 번들을 띄워 확인한다. 실패 항목 목록을 돌려준다 (빈 목록 = 통과)"""
    exe = os.path.join(app, "Contents", "MacOS", "dadumi")
    if not os.path.isfile(exe):
        return [f"실행 파일이 없음: {exe}"]
    home = tempfile.mkdtemp(prefix="dsmoke-", dir="/tmp")  # 소켓 경로가 짧아야 한다 (SUN_LEN)
    sock = os.path.join(home, "m.sock")
    rows, problems = [], []

    def row(ok, name, detail=""):
        rows.append((ok, name, detail))
        if not ok:
            problems.append(f"{name} {detail}".strip())

    try:
        print(f"\n스모크: {app}\n  임시 HOME {home}", flush=True)
        a = _launch(exe, home, sock, "run1", timeout, True)
        row(not a["died_early"], "앱이 켜져서 버팀", f"(종료 코드 {a['exit']})" if a["died_early"] else f"(pid {a['pid']}, {a['startup_s']}초)")
        row("시작 v" in a["log"], "로그에 시작 기록")
        row(a["lock_while_running"], "실행 중 running.lock 있음")
        sc = re.search(r"self_check (.*)", a["log"])
        row(bool(sc), "self_check가 돌았음", sc.group(1) if sc else "(로그에 없음)")
        if sc:
            f = dict(kv.split("=") for kv in sc.group(1).split())
            row(f.get("ffmpeg") == "ok" and f.get("ffprobe") == "ok", "번들 ffmpeg·ffprobe 실행", f"ffmpeg={f.get('ffmpeg')} ffprobe={f.get('ffprobe')}")
            # 하드웨어 인코더·VMAF는 이 Mac 사정(가상 머신·구형)에 따라 실패할 수 있어 알리기만 한다
            for k in ("hevc", "h264", "vmaf"):
                if f.get(k) != "ok":
                    print(f"  주의: self_check {k}={f.get(k)} (이 Mac에서만의 문제일 수 있음, 통과 여부에는 넣지 않음)")
        row("PANIC" not in a["log"], "로그에 PANIC 없음")
        # 처리기가 마커를 지운 뒤 같은 시그널로 끝나므로 종료 코드는 0 또는 -15(SIGTERM)가 정상. 멈춰서 KILL해야 했다면 실패
        row(a["exit"] in (0, -15) and not a.get("hung_on_term"), "SIGTERM에 제때 종료", f"(종료 코드 {a['exit']})")
        row(a["lock_removed"], "정상 종료 뒤 running.lock 지워짐")
        b = _launch(exe, home, sock, "run2", timeout, False)
        row(not b["died_early"], "다시 켜짐")
        row("정상 종료되지 않았음" not in b["log"], "다시 켰을 때 비정상 종료 기록 없음")
        row("PANIC" not in b["log"], "두 번째 실행 로그에 PANIC 없음")
        row(b["lock_removed"], "두 번째 종료 뒤 running.lock 지워짐")
        last = os.path.join(home, LOG_SUB, "last-signal")
        row(not os.path.exists(last) or "CRASH" not in _read(last), "last-signal에 CRASH 없음")
        print()
        for ok, name, detail in rows:
            print(f"  {'✓' if ok else '✗'} {name} {detail}".rstrip())
        if problems:
            print(f"\n로그 ({home}/{LOG_SUB}/dadumi.log):\n{_read(os.path.join(home, LOG_SUB, 'dadumi.log'))}")
    finally:
        subprocess.run(["pkill", "-f", os.path.join(home, "")], capture_output=True)
        if not problems:
            shutil.rmtree(home, ignore_errors=True)
    print(f"\n{'✓ 스모크 통과' if not problems else '✗ 스모크 실패'} ({sum(1 for r in rows if r[0])}/{len(rows)})")
    return problems


def main():
    ap = argparse.ArgumentParser(description="배포용 앱·dmg 만들기와 검사 (Developer ID면 공증까지)")
    ap.add_argument("--prebuilt", metavar="TAR_GZ", help=f"LGPL ffmpeg 압축 파일 (없으면 릴리스 {FFMPEG_TAG}에서 받음)")
    ap.add_argument("--sha256", help="압축 파일의 SHA-256 (없으면 옆의 .sha256 파일 사용)")
    ap.add_argument("--notary-profile", default=os.environ.get("DADUMI_NOTARY_PROFILE", "dadumi"),
                    help="notarytool store-credentials로 저장한 키체인 프로필 이름 (기본 dadumi)")
    ap.add_argument("--no-notarize", action="store_true", help="Developer ID여도 공증하지 않음 (서명만 시험할 때)")
    ap.add_argument("--updater-key", default=os.environ.get("DADUMI_UPDATER_KEY", DEFAULT_UPDATER_KEY),
                    help=f"자동 업데이트 서명 키 파일 (기본 {DEFAULT_UPDATER_KEY})")
    ap.add_argument("--no-updater", action="store_true", help="자동 업데이트 파일을 만들지 않음")
    ap.add_argument("--no-smoke", action="store_true", help="끝에 앱을 띄워 보는 스모크를 건너뜀")
    ap.add_argument("--smoke-only", nargs="?", const=os.path.join(BUNDLE, "macos", "Dadumi.app"), metavar="APP",
                    help="빌드하지 않고 이미 만든 앱(기본: 마지막 릴리스 빌드)에 스모크만 실행")
    a = ap.parse_args()
    if a.smoke_only:
        sys.exit(1 if smoke(os.path.abspath(a.smoke_only)) else 0)

    identity = identity_line()
    devid = bool(identity and identity.startswith("Developer ID Application"))
    notarizing = devid and not a.no_notarize
    if identity and not devid:
        print(f"주의: {identity} — 개발용 인증서라 다른 Mac에서는 Gatekeeper가 막습니다. 배포에는 Developer ID Application 인증서가 필요합니다")
    # 빌드 전에 공증 계정부터 확인 (몇 분 빌드한 뒤에 실패하지 않게)
    if notarizing and not notary_ready(a.notary_profile):
        sys.exit(f"키체인에 공증 프로필 '{a.notary_profile}'이 없습니다. 한 번만 실행하세요 (앱 암호를 물어봄):\n"
                 f"  xcrun notarytool store-credentials {a.notary_profile} --apple-id <Apple ID> --team-id <팀 ID>")

    # 자동 업데이트 파일은 공증한 빌드에서만 만든다 (임시 서명 앱으로 바꾸면 Gatekeeper·권한 허용이 깨진다)
    updating = notarizing and not a.no_updater
    pubkey = updater_pubkey()
    if updating:
        if not pubkey:
            sys.exit("tauri.conf.json에 plugins.updater.pubkey가 없습니다")
        if not os.path.isfile(a.updater_key):
            sys.exit(f"업데이트 서명 키가 없습니다: {a.updater_key}\n"
                     f"  처음 한 번: pnpm tauri signer generate -w {DEFAULT_UPDATER_KEY}  (그다음 .pub 내용을 tauri.conf.json pubkey에)\n"
                     "  업데이트 파일 없이 만들려면 --no-updater")
        password = updater_password()
        check_updater_key(a.updater_key, password, pubkey)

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
    with open(dmg + ".sha256", "w") as f:
        f.write(f"{digest}  {os.path.basename(dmg)}\n")
    extra = []
    if updating:
        version = info.get("CFBundleShortVersionString")
        app_submission = notarize_app(app, identity, a.notary_profile)
        extra = updater_files(app, version, a.updater_key, password, pubkey)
    print()
    print(f"✓ Dadumi {info.get('CFBundleShortVersionString')} ({info.get('CFBundleVersion')}), 서명: {identity or '임시(ad-hoc)'}")
    print(f"✓ {dmg}")
    print(f"  sha256 {digest}  ({os.path.getsize(dmg) / 1e6:.0f}MB)")
    if submission:
        print(f"✓ 공증 완료, dmg에 결과를 붙였습니다 (제출 ID {submission}). 받은 사람은 경고 없이 엽니다")
    elif devid:
        print("  공증하지 않았습니다 (--no-notarize). 이 dmg는 배포하지 마세요")
    if extra:
        print(f"✓ 자동 업데이트 파일 (앱 공증 제출 ID {app_submission}):")
        for f in extra:
            print(f"  {f}")
        v = info.get("CFBundleShortVersionString")
        print("  릴리스에 dmg와 함께 올리면 설치된 앱(이 기능이 들어간 버전부터)이 새 버전을 받습니다:")
        print(f"  gh release create v{v} --title \"Dadumi {v}\" --notes-file docs/release-notes/v{v}.md \\\n"
              f"    {dmg} {dmg}.sha256 {' '.join(extra)}")
    elif notarizing and a.no_updater:
        print("  자동 업데이트 파일은 만들지 않았습니다 (--no-updater). 설치된 앱은 이 버전을 받지 못합니다")
    elif not notarizing:
        print("  자동 업데이트 파일은 공증한 빌드(Developer ID)에서만 만듭니다")
    else:
        print("  공증 전이므로 받은 사람은 처음 한 번 시스템 설정 > 개인정보 보호 및 보안 > '그래도 열기'가 필요합니다")
    if not a.no_smoke and smoke(app):
        sys.exit(1)


if __name__ == "__main__":
    main()
