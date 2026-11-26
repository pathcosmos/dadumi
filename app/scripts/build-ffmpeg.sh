#!/usr/bin/env bash
# 배포용 ffmpeg/ffprobe 빌드: LGPL(x264·x265 없음), Apple Silicon(arm64), 최소 macOS 13.0.
# 외부 라이브러리는 libvmaf(정적, 내장 모델)뿐이고 나머지는 macOS 기본 프레임워크·라이브러리만 쓴다.
# 로컬과 GitHub Actions에서 같이 쓴다.
#
# 사용: app/scripts/build-ffmpeg.sh [출력 폴더]
#   출력: minicut-ffmpeg-<버전>-lgpl-arm64.tar.gz 와 .sha256
#   필요: Xcode 명령줄 도구, meson, ninja, pkg-config (brew install meson ninja pkg-config)
#   환경변수: WORK (작업 폴더, 기본 $TMPDIR/minicut-ffmpeg-build), JOBS (병렬 수)
set -euo pipefail

FFMPEG_VERSION=9.0.2
FFMPEG_URL="https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz"
FFMPEG_SHA256=8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e
VMAF_VERSION=3.2.1
VMAF_URL="https://github.com/Netflix/vmaf/archive/refs/tags/v${VMAF_VERSION}.tar.gz"
VMAF_SHA256=5df7386911bc15fd1ca783132528748d219768ae4fc5f8e0b61184f041648092
MIN_MACOS=13.0
ARCH=arm64

HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$(mkdir -p "${1:-$PWD}" && cd "${1:-$PWD}" && pwd)"
WORK="${WORK:-${TMPDIR:-/tmp}/minicut-ffmpeg-build}"
JOBS="${JOBS:-$(sysctl -n hw.ncpu)}"
NAME="minicut-ffmpeg-${FFMPEG_VERSION}-lgpl-${ARCH}"
PREFIX="$WORK/prefix"

[ "$(uname -m)" = "$ARCH" ] || { echo "arm64 Mac에서 실행해야 합니다 (지금: $(uname -m))" >&2; exit 1; }
for t in meson ninja pkg-config clang; do command -v "$t" >/dev/null || { echo "$t 가 필요합니다" >&2; exit 1; }; done

export MACOSX_DEPLOYMENT_TARGET="$MIN_MACOS"
# Homebrew 등 시스템에 설치된 라이브러리를 집어 오지 않도록 pkg-config 검색 경로를 빌드 prefix로 제한
export PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig"
export PKG_CONFIG_PATH=""
FLAGS="-mmacosx-version-min=$MIN_MACOS -arch $ARCH"

fetch() { # url sha256 file
  local url=$1 sum=$2 file="$WORK/dl/$3"
  mkdir -p "$WORK/dl"
  if [ ! -f "$file" ]; then curl -fL --retry 3 -o "$file.tmp" "$url" && mv "$file.tmp" "$file"; fi
  echo "$sum  $file" | shasum -a 256 -c - >/dev/null || { echo "체크섬 불일치: $file" >&2; rm -f "$file"; exit 1; }
}

echo "== 소스 받기"
fetch "$FFMPEG_URL" "$FFMPEG_SHA256" "ffmpeg-${FFMPEG_VERSION}.tar.xz"
fetch "$VMAF_URL" "$VMAF_SHA256" "vmaf-${VMAF_VERSION}.tar.gz"
rm -rf "$WORK/src" "$PREFIX" && mkdir -p "$WORK/src" "$PREFIX"
tar -xf "$WORK/dl/ffmpeg-${FFMPEG_VERSION}.tar.xz" -C "$WORK/src"
tar -xf "$WORK/dl/vmaf-${VMAF_VERSION}.tar.gz" -C "$WORK/src"

echo "== libvmaf ${VMAF_VERSION} (정적, 내장 모델)"
VSRC="$WORK/src/vmaf-${VMAF_VERSION}/libvmaf"
rm -rf "$WORK/vmaf-build"
CFLAGS="$FLAGS" CXXFLAGS="$FLAGS" LDFLAGS="$FLAGS" meson setup "$WORK/vmaf-build" "$VSRC" \
  --prefix="$PREFIX" --libdir=lib --buildtype=release --default-library=static \
  -Dbuilt_in_models=true -Denable_tests=false -Denable_docs=false -Denable_tools=false >"$WORK/vmaf-setup.log" 2>&1 \
  || { tail -30 "$WORK/vmaf-setup.log"; exit 1; }
ninja -C "$WORK/vmaf-build" -j "$JOBS" install >/dev/null

echo "== ffmpeg ${FFMPEG_VERSION} (LGPL)"
FSRC="$WORK/src/ffmpeg-${FFMPEG_VERSION}"
CONFIGURE=(
  --prefix="$PREFIX" --arch="$ARCH" --target-os=darwin --cc=clang --cxx=clang++
  --enable-static --disable-shared --pkg-config-flags=--static
  --extra-cflags="$FLAGS" --extra-cxxflags="$FLAGS" --extra-ldflags="$FLAGS" --extra-libs="-lc++ -liconv"
  --extra-version=minicut
  # 자동 감지를 끄고 필요한 것만 명시 (Homebrew의 SDL·lzma 등이 끼어들지 않게)
  --disable-autodetect
  --enable-videotoolbox --enable-audiotoolbox --enable-zlib --enable-bzlib --enable-iconv
  --enable-libvmaf
  # 앱이 쓰지 않는 것
  --disable-network --disable-avdevice --disable-ffplay --disable-doc --disable-debug
)
(cd "$FSRC" && ./configure "${CONFIGURE[@]}" >"$WORK/configure.log" 2>&1) || { tail -30 "$WORK/configure.log"; tail -40 "$FSRC/ffbuild/config.log"; exit 1; }
grep -q "^License: LGPL" "$WORK/configure.log" || { grep "^License" "$WORK/configure.log"; echo "LGPL 구성이 아닙니다" >&2; exit 1; }
make -C "$FSRC" -j "$JOBS" ffmpeg ffprobe >"$WORK/make.log" 2>&1 || { tail -40 "$WORK/make.log"; exit 1; }

echo "== 묶기"
PKG="$WORK/$NAME"
rm -rf "$PKG" && mkdir -p "$PKG/bin"
cp "$FSRC/ffmpeg" "$FSRC/ffprobe" "$PKG/bin/"
strip -x "$PKG/bin/ffmpeg" "$PKG/bin/ffprobe"
codesign -f -s - "$PKG/bin/ffmpeg" "$PKG/bin/ffprobe"
{
  echo "# ffmpeg (MiniCut 배포용 빌드) 라이선스"
  echo
  echo "이 폴더의 ffmpeg와 ffprobe는 FFmpeg ${FFMPEG_VERSION}을 GNU LGPL 2.1 이상 조건으로 빌드한 것입니다 (GPL 구성요소 없음)."
  echo "libvmaf ${VMAF_VERSION}(BSD-2-Clause-Patent)을 정적으로 포함합니다."
  echo "소스와 빌드 방법은 BUILDINFO.txt에 있습니다. 같은 소스·옵션으로 다시 빌드할 수 있습니다."
  echo
  echo "## FFmpeg: GNU Lesser General Public License v2.1"
  echo; cat "$FSRC/COPYING.LGPLv2.1"
  echo; echo "## FFmpeg LICENSE.md"; echo; cat "$FSRC/LICENSE.md"
  echo; echo "## libvmaf"; echo; cat "$WORK/src/vmaf-${VMAF_VERSION}/LICENSE"
} >"$PKG/LICENSE.md"
{
  echo "ffmpeg ${FFMPEG_VERSION}: ${FFMPEG_URL}"
  echo "  sha256 ${FFMPEG_SHA256}"
  echo "libvmaf ${VMAF_VERSION}: ${VMAF_URL}"
  echo "  sha256 ${VMAF_SHA256}"
  echo "build script: app/scripts/build-ffmpeg.sh (MiniCut repository)"
  echo "arch ${ARCH}, minimum macOS ${MIN_MACOS}, built on macOS $(sw_vers -productVersion), $(clang --version | head -1)"
  echo
  echo "configure:"
  printf '  %s\n' "${CONFIGURE[@]}" | sed "s|$PREFIX|<prefix>|g"
} >"$PKG/BUILDINFO.txt"

"$HERE/verify-ffmpeg.sh" "$PKG/bin"

# macOS 확장 속성(._ 파일)은 넣지 않는다
COPYFILE_DISABLE=1 tar --no-mac-metadata -czf "$OUT/$NAME.tar.gz" -C "$WORK" "$NAME"
(cd "$OUT" && shasum -a 256 "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
echo "OK: $OUT/$NAME.tar.gz ($(du -h "$OUT/$NAME.tar.gz" | cut -f1))"
cat "$OUT/$NAME.tar.gz.sha256"
