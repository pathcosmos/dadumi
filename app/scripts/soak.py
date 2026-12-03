#!/usr/bin/env python3
"""장시간(soak) 테스트 하네스: 디버그 빌드 Dadumi를 띄우고 MCP 도구로 편집·큐 조작을 무작위로 반복하면서
앱의 RSS·열린 파일 수·자식 ffmpeg 수·로그 폴더 크기·큐 상태를 주기적으로 CSV에 남긴다.

  python3 scripts/soak.py --minutes 30                 # 30분
  python3 scripts/soak.py --minutes 480 --seed 7       # 8시간
  python3 scripts/soak.py --minutes 1 --build          # 프런트·디버그 빌드를 먼저 만들고 1분 시험

- 앱은 HOME을 작업 폴더 안으로 바꿔 띄운다 → 설정·큐·로그가 진짜 사용자 데이터와 섞이지 않는다.
- 시험 영상은 ffmpeg testsrc2로 만든다 (작업 폴더/media). 출력은 작업 폴더/out 에 쓰고 오래된 것은 지운다.
- MCP는 `dadumi --mcp` 중계기(표준 입출력 JSON-RPC)로 쓴다. 소켓은 DADUMI_MCP_SOCKET으로 따로 둔다.
- 앱이 죽으면 그 시각과 로그 끝부분을 crash.txt에 남기고 멈춘다 (종료 코드 2).
결과: 작업 폴더의 soak.csv, soak-summary.json, (크래시 시) crash.txt. 분석은 scripts/soak-report.py.
"""
import argparse
import csv
import json
import os
import random
import select
import shutil
import signal
import subprocess
import sys
import threading
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = ROOT / "src-tauri/target/debug/dadumi"
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
CALL_TIMEOUT = 150  # enqueue가 방법을 재느라 오래 걸릴 수 있다
LOG_NAME = "com.pathcosmos.dadumi"


class Relay:
    """`dadumi --mcp` 중계기에 MCP(JSON-RPC, 줄 단위)로 말을 건다. 호출은 한 번에 하나."""

    def __init__(self, binary, sock):
        self.binary, self.sock = binary, sock
        self.lock = threading.Lock()
        self.p = None
        self.n = 0

    def _start(self):
        env = dict(os.environ, DADUMI_MCP_SOCKET=self.sock)
        self.p = subprocess.Popen([self.binary, "--mcp"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env, text=True)
        self._rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "soak", "version": "1"}})

    def _rpc(self, method, params):
        self.n += 1
        self.p.stdin.write(json.dumps({"jsonrpc": "2.0", "id": self.n, "method": method, "params": params}) + "\n")
        self.p.stdin.flush()
        ready, _, _ = select.select([self.p.stdout], [], [], CALL_TIMEOUT)
        if not ready:
            raise TimeoutError(f"{method} {CALL_TIMEOUT}초 안에 답이 없음")
        line = self.p.stdout.readline()
        if not line:
            raise ConnectionError("중계기가 닫힘")
        return json.loads(line)

    def close(self):
        if self.p and self.p.poll() is None:
            self.p.kill()
            self.p.wait()
        self.p = None

    def call(self, tool, args=None):
        """(오류 여부, 결과 글, JSON이면 파싱한 값). 중계기 자체가 망가졌으면 다시 띄워 한 번 더 시도."""
        with self.lock:
            for attempt in (0, 1):
                try:
                    if self.p is None or self.p.poll() is not None:
                        self.close()
                        self._start()
                    r = self._rpc("tools/call", {"name": tool, "arguments": args or {}})
                    res = r.get("result") or {}
                    text = next((c.get("text", "") for c in res.get("content", []) if c.get("type") == "text"), r.get("error", {}).get("message", ""))
                    try:
                        val = json.loads(text)
                    except Exception:
                        val = None
                    return bool(res.get("isError", "result" not in r)), text, val
                except (TimeoutError, ConnectionError, BrokenPipeError, ValueError) as e:
                    self.close()
                    if attempt:
                        return True, f"{type(e).__name__}: {e}", None
            return True, "unreachable", None


def make_media(media: Path, count=4, seconds=30):
    media.mkdir(parents=True, exist_ok=True)
    out = []
    for i in range(1, count + 1):
        f = media / f"t{i}.mp4"
        if not f.exists():
            subprocess.run(
                [FFMPEG, "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=size=1280x720:rate=30:duration={seconds}",
                 "-f", "lavfi", "-i", f"sine=frequency={300 * i}:duration={seconds}", "-c:v", "libx264", "-g", "15",
                 "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(f)],
                check=True,
            )
        out.append(str(f))
    return out


def descendants(pid):
    """pid의 자손 프로세스 [(pid, 명령어)]"""
    out = subprocess.run(["ps", "-axo", "pid=,ppid=,comm="], capture_output=True, text=True).stdout.splitlines()
    kids, comm = {}, {}
    for ln in out:
        parts = ln.split(None, 2)
        if len(parts) < 3:
            continue
        p, pp = int(parts[0]), int(parts[1])
        kids.setdefault(pp, []).append(p)
        comm[p] = parts[2]
    res, stack = [], [pid]
    while stack:
        for k in kids.get(stack.pop(), []):
            res.append((k, comm[k]))
            stack.append(k)
    return res


def rss_mb(pid):
    r = subprocess.run(["ps", "-o", "rss=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
    return round(int(r) / 1024, 1) if r else -1


def fd_count(pid):
    r = subprocess.run(["lsof", "-p", str(pid)], capture_output=True, text=True).stdout
    return max(0, len(r.splitlines()) - 1)


def dir_bytes(d: Path):
    return sum(f.stat().st_size for f in d.rglob("*") if f.is_file()) if d.exists() else 0


def log_counts(logdir: Path):
    warn = panic = 0
    for f in sorted(logdir.glob("dadumi.log*")):
        for ln in f.read_text(errors="replace").splitlines():
            parts = ln.split(None, 2)
            if len(parts) >= 2:
                warn += parts[1] == "WARN"
                panic += parts[1] == "PANIC"
    return warn, panic


def log_tail(logdir: Path, n=60):
    f = logdir / "dadumi.log"
    return "\n".join(f.read_text(errors="replace").splitlines()[-n:]) if f.exists() else "(로그 없음)"


COLUMNS = ["ts", "elapsed_s", "rss_mb", "fds", "ffmpeg", "log_bytes", "q_total", "q_queued", "q_running", "q_done", "q_failed", "q_cancelled", "ops", "op_errors", "warn", "panic"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--minutes", type=float, default=30)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--interval", type=float, default=10, help="기록 간격(초)")
    ap.add_argument("--workdir", default="/tmp/dadumi-soak", help="작업 폴더 (소켓 경로 제한 때문에 짧게)")
    ap.add_argument("--bin", default=str(BIN))
    ap.add_argument("--build", action="store_true", help="프런트(dist)와 디버그 빌드를 먼저 만든다 (화면이 들어 있어야 MCP가 응답함)")
    ap.add_argument("--keep", action="store_true", help="시작할 때 이전 작업 폴더를 지우지 않는다")
    a = ap.parse_args()

    if a.build:
        subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)
        subprocess.run(["cargo", "build", "--features", "tauri/custom-protocol"], cwd=ROOT / "src-tauri", check=True)
    work = Path(a.workdir)
    if work.exists() and not a.keep:
        shutil.rmtree(work)
    home, out_dir = work / "home", work / "out"
    for d in (home, out_dir):
        d.mkdir(parents=True, exist_ok=True)
    sock = str(work / "m.sock")
    if len(sock) > 90:
        sys.exit(f"소켓 경로가 너무 김: {sock}")
    logdir = home / "Library/Logs" / LOG_NAME
    media = make_media(work / "media")
    rnd = random.Random(a.seed)

    env = dict(os.environ, HOME=str(home), DADUMI_MCP_SOCKET=sock)
    app = subprocess.Popen([a.bin], env=env, stdout=open(work / "app.out", "w"), stderr=subprocess.STDOUT)
    relay = Relay(a.bin, sock)
    print(f"앱 pid={app.pid}  작업 폴더={work}  시드={a.seed}  {a.minutes}분", flush=True)

    # 창이 준비될 때까지
    for _ in range(60):
        if app.poll() is not None:
            sys.exit(f"앱이 시작 직후 종료됨 (코드 {app.returncode})")
        err, text, _ = relay.call("get_status")
        if not err:
            break
        time.sleep(2)
    else:
        app.kill()
        sys.exit(f"앱이 응답하지 않음: {text}")

    relay.call("update_settings", {"settings": {
        "outputDir": str(out_dir), "encodeMode": "fixed", "resolution": "720", "videoBitrateMbps": 8,
        "codec": "h264_videotoolbox", "nameRule": "{name}_{today}"}, "name": "soak"})

    start = time.time()
    end = start + a.minutes * 60
    stats = Counter()
    errors = Counter()
    state = {"queue": [], "crashed": False}

    def fmt_err(text):
        return text.split("\n")[0][:90]

    def queue():
        err, text, val = relay.call("get_queue")
        jobs = val if isinstance(val, list) else (val or {}).get("jobs", []) if isinstance(val, dict) else []
        if not err:
            state["queue"] = jobs
        return jobs

    def op(tool, args=None):
        err, text, val = relay.call(tool, args)
        stats["ops"] += 1
        stats[f"op:{tool}"] += 1
        if err:
            stats["op_errors"] += 1
            errors[f"{tool}: {fmt_err(text)}"] += 1
        return err, val

    def crash_check():
        if app.poll() is None:
            return False
        state["crashed"] = True
        sig = -app.returncode if app.returncode < 0 else None
        msg = f"앱이 종료됨: {time.strftime('%Y-%m-%d %H:%M:%S')} (경과 {time.time() - start:.0f}초) 종료코드={app.returncode}" + (f" 시그널={signal.Signals(sig).name}" if sig else "")
        sigf = logdir / "last-signal"
        body = msg + "\n--- dadumi.log 끝 ---\n" + log_tail(logdir)
        if sigf.exists():
            body += "\n--- 시그널 기록 ---\n" + sigf.read_text(errors="replace")
        (work / "crash.txt").write_text(body)
        print(msg, flush=True)
        return True

    # ───── 기록 스레드 ─────
    csv_f = open(work / "soak.csv", "w", newline="")
    w = csv.writer(csv_f)
    w.writerow(COLUMNS)
    stop = threading.Event()

    def sample():
        while not stop.is_set():
            if app.poll() is not None:
                return
            jobs = queue()
            st = Counter(j.get("status") for j in jobs if isinstance(j, dict))
            warn, panic = log_counts(logdir)
            ff = sum(1 for _, c in descendants(app.pid) if "ffmpeg" in c)
            w.writerow([time.strftime("%H:%M:%S"), round(time.time() - start), rss_mb(app.pid), fd_count(app.pid), ff, dir_bytes(logdir),
                        len(jobs), st["queued"], st["running"], st["done"], st["failed"], st["cancelled"], stats["ops"], stats["op_errors"], warn, panic])
            csv_f.flush()
            stop.wait(a.interval)

    th = threading.Thread(target=sample, daemon=True)
    th.start()

    def clean_outputs():
        """오래된 출력 파일을 지운다 (디스크가 차지 않게). 인코딩 중인 파일은 최근에 쓰였으므로 건드리지 않는다"""
        for f in out_dir.glob("*"):
            try:
                if time.time() - f.stat().st_mtime > 90:
                    f.unlink()
            except OSError:
                pass

    # ───── 무작위 조작 ─────
    def new_project():
        n = rnd.randint(1, 3)
        clips = []
        for path in rnd.sample(media, n):
            segs = []
            t = 0.0
            for _ in range(rnd.randint(0, 3)):
                s = round(rnd.uniform(t, 26), 2)
                e = round(min(30, s + rnd.uniform(0.5, 8.0)), 2)
                if e - s >= 0.2:
                    segs.append({"start": s, "end": e})
                    t = e + 0.05
            clips.append({"path": path, **({"segments": segs} if segs else {})})
        op("set_project", {"project": {"clips": clips, "mode": rnd.choice(["join", "each"])}})

    def pick(statuses):
        js = [j for j in state["queue"] if isinstance(j, dict) and j.get("status") in statuses and j.get("id")]
        return rnd.choice(js)["id"] if js else None

    def enqueue():
        if len(state["queue"]) >= 14:
            return op("clear_finished")
        new_project()
        op("enqueue")

    actions = [
        (enqueue, 5), (new_project, 3),
        (lambda: op("start_encoding"), 5), (lambda: op("pause_encoding"), 1),
        (lambda: (lambda i: i and op("cancel_job", {"id": i}))(pick({"queued", "running"})), 3),
        (lambda: (lambda i: i and op("retry_job", {"id": i}))(pick({"failed", "cancelled"})), 3),
        (lambda: (lambda i: i and op("remove_job", {"id": i}))(pick({"done", "failed", "cancelled", "queued"})), 1),
        (lambda: op("clear_finished"), 2), (lambda: op("get_status"), 1),
    ]
    fns, wts = zip(*actions)
    last_clean = 0
    try:
        op("start_encoding")
        while time.time() < end:
            if crash_check():
                break
            rnd.choices(fns, wts)[0]()
            if time.time() - last_clean > 60:
                clean_outputs()
                last_clean = time.time()
            time.sleep(rnd.uniform(0.5, 4))
            queue()
    except KeyboardInterrupt:
        print("중단됨", flush=True)
    crash_check()

    # ───── 정리·요약 ─────
    stop.set()
    th.join(timeout=15)
    csv_f.close()
    clean_exit = None
    if not state["crashed"]:
        relay.call("pause_encoding")
        app.send_signal(signal.SIGTERM)
        try:
            app.wait(timeout=30)
        except subprocess.TimeoutExpired:
            app.kill()
            app.wait()
        clean_exit = not (logdir / "running.lock").exists()
    relay.close()
    warn, panic = log_counts(logdir)
    summary = {
        "minutes": round((time.time() - start) / 60, 1), "seed": a.seed, "crashed": state["crashed"],
        "ops": stats["ops"], "op_errors": stats["op_errors"], "warn": warn, "panic": panic,
        "running_lock_removed_after_sigterm": clean_exit,
        "op_counts": {k[3:]: v for k, v in stats.items() if k.startswith("op:")},
        "error_kinds": errors.most_common(15),
    }
    (work / "soak-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2))
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    sys.exit(2 if state["crashed"] else 0)


if __name__ == "__main__":
    main()
