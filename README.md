# Claude Limits Bar

Claude Code의 5-hour / Weekly 한도를 VS Code 상태바 중앙에 표시합니다. Anthropic과 무관한 비공식 확장입니다.

![창 폭별 표시 예시](images/preview.png)

창이 좁아질수록 다음 순서로 줄어듭니다.

1. `5-hour limit ▬▬ 30% in 2h 29m`  `Weekly limit ▬▬ 85% in 1d 15h`
2. `5-hour limit 30% in 2h 29m`  `Weekly limit 85% in 1d 15h`
3. `5h 30% (2h 29m)`  `7d 85% (1d 15h)`
4. `5h 30%`  `7d 85%`
5. `30%`  `85%`

- 클릭하면 바로 새로고침합니다.
- 다른 확장이 상태바 왼쪽에 항목을 추가해 중앙에서 어긋나면 툴팁의 ← → 로 보정하세요 (`claudeLimits.centerOffset`).
- 값은 설치된 Claude Code에 `get_usage` 요청을 보내 읽습니다. 실험적 기능이라 Claude Code 업데이트로 바뀔 수 있습니다.
- 창 폭 자동 감지는 Windows에서만 됩니다. 다른 OS에서는 `claudeLimits.displayMode`로 고정하세요.

창 폭 측정에 [koffi](https://koffi.dev) (MIT)를 포함합니다.

## 빌드와 설치

컴파일 과정이 없는 순수 JavaScript입니다.

```
npx @vscode/vsce package --no-dependencies
code --install-extension claude-limits-bar-1.0.0.vsix
```

Claude Code 확장이 설치되어 있고 Claude 구독 계정으로 로그인되어 있어야 합니다.
