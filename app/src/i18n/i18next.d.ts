import "i18next";
import type { koResources } from "./index";

/** t("key") 의 키를 한국어 카탈로그 기준으로 타입 검사한다 (없는 키는 tsc 오류) */
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "app";
    resources: typeof koResources;
    returnNull: false;
  }
}
