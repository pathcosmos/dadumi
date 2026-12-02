#!/usr/bin/env python3
"""soak.py가 남긴 CSV를 분석한다: 처음 10%와 마지막 10%의 평균을 비교해 증가율과 판정(평탄/의심/누수)을 낸다.

  python3 scripts/soak-report.py                       # /tmp/dadumi-soak/soak.csv
  python3 scripts/soak-report.py /path/to/soak.csv

판정 (지표마다 같은 기준, 숫자는 처음 10% 평균 → 마지막 10% 평균):
  RSS(MB)      증가율 < 10% 평탄 · 10~30% 또는 증가가 20MB 미만이면 의심 · 30% 이상이면서 20MB 이상 늘고 중간(40~50%)보다도 커졌으면 누수
  열린 파일 수   +5 이하 또는 < 10% 평탄 · 10~30% 의심 · 30% 이상이면서 +20 이상 누수
  자식 ffmpeg    작업이 돌고 있지 않은데(q_running=0) ffmpeg가 남아 있는 표본이 3% 넘으면 의심, 10% 넘으면 누수. 동시에 3개 넘게 뜬 적이 있어도 의심
  로그 크기     로테이션 상한(5MB+)을 넘으면 누수, 마지막 10%가 처음 10%보다 크면서 상한의 80%를 넘으면 의심
  크래시·PANIC  하나라도 있으면 무조건 누수가 아니라 별도 '실패'로 표시
종료 코드: 0 = 모두 평탄/의심, 1 = 누수 또는 실패 있음.
"""
import csv
import json
import statistics as st
import sys
from pathlib import Path

LOG_CAP = 5 * 1024 * 1024 + 512 * 1024  # 1MB × 5 로테이션 + 현재 파일 여유


def load(path):
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        for k, v in r.items():
            if k != "ts":
                r[k] = float(v)
    return rows


def parts(vals):
    n = len(vals)
    k = max(1, n // 10)
    mid_lo = int(n * 0.4)
    mid = vals[mid_lo : max(mid_lo + 1, int(n * 0.5))]
    return st.mean(vals[:k]), st.mean(mid), st.mean(vals[-k:])


def slope_per_hour(rows, key):
    xs = [r["elapsed_s"] for r in rows]
    ys = [r[key] for r in rows]
    mx, my = st.mean(xs), st.mean(ys)
    den = sum((x - mx) ** 2 for x in xs)
    return 0.0 if den == 0 else sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den * 3600


def rate(a, b):
    return (b - a) / a * 100 if a else (0.0 if b == 0 else float("inf"))


def judge_growth(first, mid, last, min_abs, big_abs):
    pct, d = rate(first, last), last - first
    if pct < 10 or d <= min_abs:
        return "평탄"
    if pct >= 30 and d >= big_abs and last > mid:
        return "누수"
    return "의심"


def main():
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/dadumi-soak/soak.csv")
    rows = load(path)
    if len(rows) < 10:
        sys.exit(f"표본이 너무 적음({len(rows)}개). 10개 이상 필요")
    summary_file = path.with_name("soak-summary.json")
    summary = json.loads(summary_file.read_text()) if summary_file.exists() else {}
    dur_min = rows[-1]["elapsed_s"] / 60
    print(f"표본 {len(rows)}개, 기록 {dur_min:.1f}분, 처음·마지막 {max(1, len(rows) // 10)}개씩 비교 ({path})")
    print(f"{'지표':<14}{'처음 10%':>12}{'마지막 10%':>12}{'증가':>10}{'증가율':>9}{'시간당 기울기':>14}  판정")
    verdicts = {}

    def line(name, key, unit, mn, big):
        a, m, b = parts([r[key] for r in rows])
        v = judge_growth(a, m, b, mn, big)
        verdicts[name] = v
        print(f"{name:<14}{a:>12.1f}{b:>12.1f}{b - a:>+10.1f}{rate(a, b):>8.1f}%{slope_per_hour(rows, key):>+12.1f}{unit:<2}  {v}")

    line("RSS (MB)", "rss_mb", "MB", 20, 20)
    line("열린 파일 수", "fds", "개", 5, 20)

    orphan = sum(1 for r in rows if r["ffmpeg"] > 0 and r["q_running"] == 0) / len(rows) * 100
    peak = max(r["ffmpeg"] for r in rows)
    fa, _, fb = parts([r["ffmpeg"] for r in rows])
    verdicts["자식 ffmpeg"] = "누수" if orphan > 10 else "의심" if orphan > 3 or peak > 3 else "평탄"
    print(f"{'자식 ffmpeg':<14}{fa:>12.2f}{fb:>12.2f}{fb - fa:>+10.2f}{'':>9}{'':>14}  {verdicts['자식 ffmpeg']}   (최대 {peak:.0f}개, 작업 없는데 남은 표본 {orphan:.1f}%)")

    la, _, lb = parts([r["log_bytes"] for r in rows])
    top = max(r["log_bytes"] for r in rows)
    verdicts["로그 크기"] = "누수" if top > LOG_CAP else "의심" if lb > la and lb > LOG_CAP * 0.8 else "평탄"
    print(f"{'로그 (KB)':<14}{la / 1024:>12.1f}{lb / 1024:>12.1f}{(lb - la) / 1024:>+10.1f}{rate(la, lb):>8.1f}%{slope_per_hour(rows, 'log_bytes') / 1024:>+12.1f}KB  {verdicts['로그 크기']}   (최대 {top / 1024:.0f}KB, 상한 {LOG_CAP // 1024}KB)")

    last = rows[-1]
    q = parts([r["q_total"] for r in rows])
    print(f"\n큐: 마지막 {last['q_total']:.0f}개 (대기 {last['q_queued']:.0f}·진행 {last['q_running']:.0f}·완료 {last['q_done']:.0f}·실패 {last['q_failed']:.0f}·취소 {last['q_cancelled']:.0f}), 평균 처음 {q[0]:.1f} → 마지막 {q[2]:.1f}")
    print(f"조작 {last['ops']:.0f}번 (도구가 거절한 것 {last['op_errors']:.0f}번), 로그 WARN {last['warn']:.0f}개 · PANIC {last['panic']:.0f}개")

    failed = []
    if summary.get("crashed"):
        failed.append("앱이 도중에 종료됨 (crash.txt 확인)")
    if last["panic"] > 0:
        failed.append(f"로그에 PANIC {last['panic']:.0f}개")
    if summary.get("running_lock_removed_after_sigterm") is False:
        failed.append("SIGTERM 뒤 running.lock이 남음")
    if summary.get("op_errors") and summary.get("error_kinds"):
        print("거절된 조작 종류(정상 거절 포함):")
        for k, n in summary["error_kinds"][:8]:
            print(f"  {n:>4}  {k}")
    leaks = [k for k, v in verdicts.items() if v == "누수"]
    sus = [k for k, v in verdicts.items() if v == "의심"]
    print()
    for f in failed:
        print(f"실패: {f}")
    print(f"종합: {'실패' if failed else '누수' if leaks else '의심' if sus else '평탄'}" + (f"  (누수: {', '.join(leaks)})" if leaks else "") + (f"  (의심: {', '.join(sus)})" if sus else ""))
    sys.exit(1 if failed or leaks else 0)


if __name__ == "__main__":
    main()
