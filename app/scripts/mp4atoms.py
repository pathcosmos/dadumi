"""mp4 최상위 원자(atom) 읽기: 색인(moov)이 영상 데이터(mdat)보다 앞에 있는지 확인하는 데 쓴다."""
import struct


def top_atoms(path):
    """[(이름, 시작 위치, 크기), ...] — 최상위 원자만"""
    out = []
    with open(path, "rb") as f:
        f.seek(0, 2)
        end = f.tell()
        pos = 0
        while pos + 8 <= end:
            f.seek(pos)
            size, name = struct.unpack(">I4s", f.read(8))
            if size == 1:
                size = struct.unpack(">Q", f.read(8))[0]
            elif size == 0:
                size = end - pos
            out.append((name.decode("latin-1"), pos, size))
            if size < 8:
                break
            pos += size
    return out


def moov_first(path):
    names = [n for n, _, _ in top_atoms(path)]
    return "moov" in names and "mdat" in names and names.index("moov") < names.index("mdat")


def moov_size(path):
    return next((s for n, _, s in top_atoms(path) if n == "moov"), 0)
