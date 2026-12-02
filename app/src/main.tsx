import React from "react";
import ReactDOM from "react-dom/client";
// 다국어 준비를 화면보다 먼저 (첫 화면부터 지난번 언어로)
import { currentLanguage } from "./i18n";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installGlobalHandlers } from "./core/diag";

installGlobalHandlers();

document.documentElement.lang = currentLanguage();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
