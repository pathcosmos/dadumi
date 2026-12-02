/**
 * 미리보기용 사본(프록시, Rust proxy.rs가 앱 캐시에 자동으로 만든다).
 * - 끄는 동안 원본 위에 겹쳐 보여 준다 (원본은 정확한 이동이 수십 ms, 사본은 1~3ms). 멈추거나 재생하면 원본으로.
 * - WebKit이 열지 못하는 파일은 사본으로 재생한다.
 */

/** WebKit(macOS)이 열지 못하는 컨테이너 (proxy.rs의 UNPLAYABLE_EXT와 같게) */
export const UNPLAYABLE_EXT = ["mkv", "avi", "mts", "m2ts", "ts", "mpg", "mpeg", "vob", "wmv", "flv"];

/** 확장자로 본 "편집 화면에서 원본을 재생할 수 없는 파일" */
export function unplayable(path: string): boolean {
  const name = path.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 && UNPLAYABLE_EXT.includes(name.slice(dot + 1).toLowerCase());
}

/** 사본을 만들 다음 파일: 재생할 수 없는 파일 먼저, 그다음 타임라인 순서. done: 이미 결과가 있는 경로 */
export function nextProxy(paths: string[], done: (p: string) => boolean): string | null {
  const todo = paths.filter((p) => !done(p));
  return todo.find(unplayable) ?? todo[0] ?? null;
}

/** 만드는 중인 사본의 진행 (0~1). paused: 인코딩이 끝나기를 기다리는 중 */
export type ProxyProgress = { ratio: number; paused: boolean };
