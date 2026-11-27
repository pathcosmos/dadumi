import { openSync, readSync, closeSync, fstatSync } from "node:fs";

/** mp4 최상위 원자(atom) 목록 [이름, 시작, 크기] — 테스트에서 색인(moov) 위치를 확인하는 데 쓴다 */
export function topAtoms(path: string): [string, number, number][] {
  const fd = openSync(path, "r");
  try {
    const end = fstatSync(fd).size;
    const out: [string, number, number][] = [];
    const buf = Buffer.alloc(16);
    let pos = 0;
    while (pos + 8 <= end) {
      readSync(fd, buf, 0, 16, pos);
      let size = buf.readUInt32BE(0);
      const name = buf.toString("latin1", 4, 8);
      if (size === 1) size = Number(buf.readBigUInt64BE(8));
      else if (size === 0) size = end - pos;
      out.push([name, pos, size]);
      if (size < 8) break;
      pos += size;
    }
    return out;
  } finally {
    closeSync(fd);
  }
}

/** 색인(moov)이 영상 데이터(mdat)보다 앞에 있는지 (업로드·스트리밍용 배치) */
export function moovFirst(path: string): boolean {
  const n = topAtoms(path).map((a) => a[0]);
  return n.includes("moov") && n.includes("mdat") && n.indexOf("moov") < n.indexOf("mdat");
}
