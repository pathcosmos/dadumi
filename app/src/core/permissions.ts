/**
 * macOS 개인정보 보호(TCC) 관련 판단.
 * 서명·공증한 앱이라도 데스크탑·문서·다운로드 폴더, 외장(이동식)·네트워크 드라이브는 앱이 처음 열 때 macOS가 허용을 묻는다.
 * 사용자가 거부하면 파일 읽기·쓰기가 "Operation not permitted"(EPERM, os error 1)로 실패한다. ffmpeg도 같은 문구를 낸다.
 */

/** macOS가 접근을 막아 실패한 오류인지 (Rust io 오류, ffmpeg 출력 모두) */
export const isPermissionError = (msg: string | null | undefined): boolean => !!msg && /Operation not permitted|\(os error 1\)/i.test(msg);

/**
 * 앱이 스스로(사용자가 고르지 않았는데) 열면 macOS가 허용을 묻는 위치인지.
 * 앱을 켜자마자 묻지 않도록, 시작할 때의 자동 점검은 이런 곳을 건드리지 않는다.
 */
export function isProtectedPath(p: string): boolean {
  return p.startsWith("/Volumes/") || /^\/Users\/[^/]+\/(Desktop|Documents|Downloads|Library\/Mobile Documents)(\/|$)/.test(p);
}
