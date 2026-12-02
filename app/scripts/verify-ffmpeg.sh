#!/usr/bin/env bash
# 배포용 ffmpeg/ffprobe 검사: 외부 의존 없음, 최소 macOS, LGPL, 앱이 쓰는 기능, 실제 인코딩·분석·디코딩.
# 사용: app/scripts/verify-ffmpeg.sh <bin 폴더> [최대 허용 최소 macOS, 기본 13.0]
#   ALLOW_NO_HW=1: 하드웨어 인코더(VideoToolbox)를 못 쓰는 환경(CI 가상 머신 등)에서는 그 시험만 건너뛴다.
#                  인코더가 들어 있는지는 그대로 검사하고, 실제 하드웨어 시험은 bundle-ffmpeg.py --prebuilt 때 다시 한다.
set -uo pipefail

BIN="$(cd "${1:?bin 폴더를 지정하세요}" && pwd)"
MAX_MINOS="${2:-13.0}"
FF="$BIN/ffmpeg"; FP="$BIN/ffprobe"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
fail=0
ok() { printf '  ✓ %s\n' "$1"; }
bad() { printf '  ✕ %s\n' "$1"; fail=1; }
q() { "$FF" -hide_banner -loglevel error -nostdin -y "$@"; }

echo "== 바이너리"
for b in "$FF" "$FP"; do
  n=$(basename "$b")
  [ -x "$b" ] || { bad "$n 없음"; continue; }
  ext=$(otool -L "$b" | tail -n +2 | awk '{print $1}' | grep -Ev '^(/usr/lib/|/System/)' || true)
  [ -z "$ext" ] && ok "$n: 시스템 라이브러리만 사용" || bad "$n: 외부 라이브러리 $(echo $ext)"
  minos=$(otool -l "$b" | awk '/LC_BUILD_VERSION/{f=1} f&&/minos/{print $2; exit}')
  [ -n "$minos" ] && [ "$(printf '%s\n%s\n' "$minos" "$MAX_MINOS" | sort -V | tail -1)" = "$MAX_MINOS" ] \
    && ok "$n: 최소 macOS $minos" || bad "$n: 최소 macOS ${minos:-알 수 없음} (> $MAX_MINOS)"
  lipo -archs "$b" | grep -qw arm64 && ok "$n: $(lipo -archs "$b")" || bad "$n: arm64 아님"
done
"$FP" -version >/dev/null 2>&1 && ok "ffprobe 실행" || bad "ffprobe 실행 실패"
"$FF" -version >/dev/null 2>&1 || { bad "ffmpeg 실행 실패"; exit 1; }
"$FF" -version | head -1 | sed 's/^/  /'

echo "== 라이선스"
conf=$("$FF" -hide_banner -buildconf)
lic=$("$FF" -hide_banner -L | head -3 | tr '\n' ' ')
if echo "$conf" | grep -qE -- '--enable-(gpl|nonfree)'; then bad "GPL/nonfree 구성: $lic"; else ok "LGPL ($(echo "$lic" | grep -oE 'GNU Lesser[^.]*' | head -1))"; fi

echo "== 앱이 쓰는 구성요소"
enc=$("$FF" -hide_banner -encoders); fil=$("$FF" -hide_banner -filters); mux=$("$FF" -hide_banner -muxers)
has() { echo "$1" | grep -qE "^ [A-Z.]{6} $2 "; }
hasm() { echo "$1" | grep -qE "^ [ DE.]+ $2 "; }
for e in hevc_videotoolbox h264_videotoolbox aac mjpeg; do has "$enc" "$e" && ok "인코더 $e" || bad "인코더 $e 없음"; done
for e in libx264 libx265; do has "$enc" "$e" && bad "GPL 인코더 $e 포함" || true; done
miss=""
for f in scale pad setsar fps format concat setpts lutyuv lut3d signalstats metadata apad afade atrim aresample aformat select showinfo scale_vt bwdif libvmaf testsrc2 split; do
  echo "$fil" | grep -qE "^ [A-Z.]{2,3} $f " || miss="$miss $f"
done
[ -z "$miss" ] && ok "필터 25종 (앱 21종 + 점검용)" || bad "필터 없음:$miss"
for m in mp4 null image2; do hasm "$mux" "$m" && ok "먹서 $m" || bad "먹서 $m 없음"; done

echo "== 실제 동작"
src() { echo "testsrc2=s=$1:r=30:d=$2"; }
hw() { # 설명, 출력 파일, 인코딩 인자... (하드웨어를 못 쓰는 환경이면 소프트웨어 mpeg4로 시험 파일만 만든다)
  local what=$1 out=$2; shift 2
  if q "$@" "$out"; then ok "$what"
  elif [ "${ALLOW_NO_HW:-}" = 1 ]; then
    printf '  – %s: 이 환경에서 하드웨어 인코더를 쓸 수 없어 건너뜀\n' "$what"
    q -filter_complex "$(src 320x240 0.5),format=yuv420p[v];sine=d=0.5[a]" -map "[v]" -map "[a]" -c:v mpeg4 -c:a aac "$out" || bad "$what: 대체 시험 파일도 만들 수 없음"
  else bad "$what 실패"; fi
}
hw "하드웨어 HEVC 10bit → mp4" "$T/hevc.mp4" -filter_complex "$(src 320x240 0.5),format=p010le[v]" -map "[v]" -c:v hevc_videotoolbox -q:v 60 -profile:v main10 -tag:v hvc1 -color_range tv
hw "하드웨어 H.264 + AAC → mp4" "$T/h264.mp4" -filter_complex "$(src 320x240 0.5),format=yuv420p[v];sine=d=0.5[a]" -map "[v]" -map "[a]" -c:v h264_videotoolbox -b:v 2M -c:a aac -b:a 192k -movflags +faststart
score=$("$FF" -hide_banner -nostdin -filter_complex "$(src 320x240 0.3),format=yuv420p,split[a][b];[a][b]libvmaf=n_threads=2" -f null - 2>&1 | grep -oE 'VMAF score: [0-9.]+' | awk '{print $3}')
[ -n "$score" ] && awk "BEGIN{exit !($score > 90)}" && ok "VMAF (내장 모델) 점수 $score" || bad "VMAF 실패 (${score:-점수 없음})"
q -ss 0.1 -i "$T/hevc.mp4" -frames:v 1 -vf "scale=160:-2:out_range=limited,format=yuv420p,lutyuv=y=trunc(val*4587/4096)-13" -q:v 3 "$T/frame.jpg" && [ -s "$T/frame.jpg" ] \
  && ok "프레임 → JPG (색 비교 미리보기)" || bad "JPG 출력 실패"
"$FF" -hide_banner -nostdin -i "$T/h264.mp4" -frames:v 1 -vf "signalstats,metadata=print" -f null - 2>&1 | grep -q "lavfi.signalstats.YAVG" \
  && ok "색 분석 (signalstats)" || bad "색 분석 실패"
dur=$("$FP" -v error -show_entries format=duration -of csv=p=0 "$T/hevc.mp4")
[ -n "$dur" ] && ok "ffprobe 길이 읽기 (${dur}s)" || bad "ffprobe 길이 읽기 실패"

# 앱이 받는 다른 형식: 만들어서 끝까지 디코딩해 본다 (mkv·mts·avi·mov)
q -filter_complex "$(src 320x240 0.5),format=yuv420p[v];sine=d=0.5[a]" -map "[v]" -map "[a]" -c:v mpeg2video -c:a ac3 -f mpegts "$T/a.mts" || true
q -i "$T/h264.mp4" -c copy "$T/a.mkv" || true
q -filter_complex "$(src 320x240 0.5),format=yuv420p[v];sine=d=0.5[a]" -map "[v]" -map "[a]" -c:v mpeg4 -c:a pcm_s16le "$T/a.avi" || true
q -filter_complex "$(src 320x240 0.5),format=yuv422p10le[v]" -map "[v]" -c:v prores -c:a pcm_s16le "$T/a.mov" || true
for f in a.mkv a.mts a.avi a.mov; do
  [ -s "$T/$f" ] && "$FF" -hide_banner -loglevel error -nostdin -i "$T/$f" -f null - && ok "디코딩 $f ($("$FP" -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$T/$f" | grep -m1 . | tr -d ,))" || bad "디코딩 $f 실패"
done
"$FF" -hide_banner -loglevel error -nostdin -i "$T/hevc.mp4" -f null - && ok "디코딩 $("$FP" -v error -select_streams v:0 -show_entries stream=codec_name,pix_fmt -of csv=p=0 "$T/hevc.mp4")" || bad "디코딩 hevc.mp4 실패"

echo
[ $fail = 0 ] && echo "검사 통과" || { echo "검사 실패"; exit 1; }
