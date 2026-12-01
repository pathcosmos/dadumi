# 릴리스 노트

GitHub 릴리스 설명의 원본입니다. 버전마다 `v<버전>.md` 하나를 두고, 릴리스를 만들거나 고칠 때 그대로 씁니다.

```bash
gh release create v0.1.2 --title "Dadumi 0.1.2" --notes-file docs/release-notes/v0.1.2.md <dmg> <dmg>.sha256
```

자동 업데이트가 들어간 버전부터는 `pnpm build:release`가 만든 업데이트 파일 세 개(`release/bundle/updater/`의 `.app.tar.gz`, `.sig`, `latest.json`)도 함께 올립니다(스크립트가 끝에 전체 명령을 출력). `latest.json`에는 이 노트의 언어별 요약과 바뀐 점이 들어가 앱의 업데이트 창에 나오므로, **노트를 먼저 써 두고 빌드**합니다. 언어마다 맨 위 요약과 첫 소제목(바뀐 점) 목록까지만 쓰입니다.

```bash
gh release edit v0.1.2 --notes-file docs/release-notes/v0.1.2.md
```

## 형식

앱과 같은 16개 언어로 씁니다(`app/src/locales/`의 언어와 같은 순서).

1. 맨 위 한 줄: 언어 목록 (펼쳐진 English·한국어는 굵게).
2. `## English`, `## 한국어`: 늘 펼쳐 둡니다.
3. 나머지 14개 언어는 `<details><summary><b>언어 이름</b></summary>` … `</details>`로 접어 둡니다. `<summary>` 다음 줄과 `</details>` 앞 줄은 비워야 안의 Markdown(굵게, 목록)이 그려집니다.
4. 언어마다 같은 순서: 한 줄 요약 → 바뀐 점 → 설치 → 요구 사항.
5. 맨 아래 공통: dmg의 SHA-256, ffmpeg 빌드 자료 링크와 라이선스, 번역 검토 안내 한 줄.

macOS 화면 이름(시스템 설정의 메뉴 경로, "허용" 같은 버튼)은 그 언어의 macOS 표기를 따르고, 앱 안 문구는 `app/src/locales/<언어>/`의 번역과 맞춥니다. 한국어·영어 외 번역은 원어민 검토 전입니다.

올리기 전에 GitHub와 같은 방식으로 그려 보고(접힌 언어 14개, 펼친 제목 2개가 나와야 함), 체크섬이 올린 파일과 같은지 확인합니다.

```bash
gh api markdown -f mode=gfm -f context=pathcosmos/dadumi -F text=@docs/release-notes/v0.1.2.md | grep -c "<summary>"
```

```bash
gh release view v0.1.2 --json assets -q '.assets[].digest'
```
