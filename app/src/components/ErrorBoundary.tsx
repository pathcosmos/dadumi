import { Component, type ErrorInfo, type ReactNode } from "react";
import { formatError, logEvent } from "../core/diag";

/**
 * 화면을 그리다 던져진 오류를 잡아 흰 화면 대신 복구 화면을 보여 준다.
 * 번역 모듈 자체가 문제일 수 있어, 이 화면의 문구는 번역하지 않고 한국어·영어를 같이 적는다.
 * 작업 내용은 자동 저장되어 있으므로 다시 불러오면 이어서 할 수 있다.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logEvent("ERROR", `ErrorBoundary: ${formatError(error)}\n컴포넌트 스택:${info.componentStack ?? ""}`);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" style={{ padding: 24, fontFamily: "system-ui", maxWidth: 640, margin: "10vh auto" }}>
        <h2>문제가 생겨 화면을 그리지 못했습니다 / Something went wrong</h2>
        <p>작업 내용은 자동 저장되어 있습니다. 다시 불러오면 이어서 할 수 있습니다.</p>
        <p>Your work is saved automatically. Reload to continue.</p>
        <button onClick={() => window.location.reload()}>다시 불러오기 / Reload</button>
        <pre style={{ whiteSpace: "pre-wrap", opacity: 0.7, marginTop: 16 }}>{error.message}</pre>
      </div>
    );
  }
}
