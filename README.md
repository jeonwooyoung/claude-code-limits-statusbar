# Claude Limits Bar

[한국어](#한국어)

An extension for an extension: shows Claude Code's 5-hour and weekly usage limits in the center of the VS Code status bar. Unofficial, not affiliated with Anthropic.

![Status bar at different window widths](images/preview.png)

The narrower the window, the less it shows:

1. `5-hour limit ▬▬ 30% in 2h 29m`  `Weekly limit ▬▬ 85% in 1d 15h`
2. `5-hour limit 30% in 2h 29m`  `Weekly limit 85% in 1d 15h`
3. `5h 30% (2h 29m)`  `7d 85% (1d 15h)`
4. `5h 30%`  `7d 85%`
5. `30%`  `85%`

## Requirements

- The Claude Code extension, signed in with a Claude subscription
- Windows, for automatic window-width detection. On other systems, set `claudeLimits.displayMode` to a fixed level.

## Build and install

Plain JavaScript, no compile step.

```
npx @vscode/vsce package --no-dependencies
code --install-extension claude-limits-bar-1.0.1.vsix
```

## Usage

- Click the item to refresh right away.
- VS Code has no centered status bar items, so the position is estimated. If it is off, use the ← → links in the tooltip.

## Settings

| Setting | Default | Description |
|---|---|---|
| `claudeLimits.displayMode` | `auto` | `auto`, `full`, `noBar`, `short`, `compact` or `minimal` |
| `claudeLimits.refreshMinutes` | `2` | Refresh interval in minutes (5x longer while the window is inactive) |
| `claudeLimits.warningPercent` | `80` | Turns orange from this percentage |
| `claudeLimits.centerOffset` | `0` | Position correction in px (negative = left) |
| `claudeLimits.claudePath` | empty | Path to the `claude` executable. Empty uses the one bundled with the Claude Code extension |
| `claudeLimits.debug` | `false` | Logs layout calculations to the Output panel |

## How it works

It sends a `get_usage` request to the installed Claude Code. This makes no model call, so it does not use up your limits, and the extension never reads your login token. The request is experimental and may break with a Claude Code update.

## License

MIT. Bundles [koffi](https://koffi.dev) (MIT) to measure the window width.

---

# 한국어

확장을 위한 확장: Claude Code의 5-hour / Weekly 사용량 한도를 VS Code 상태바 중앙에 표시합니다. Anthropic과 무관한 비공식 확장입니다.

창이 좁아질수록 표시되는 정보가 위 예시의 1번에서 5번 순서로 줄어듭니다.

## 필요한 것

- Claude 구독 계정으로 로그인된 Claude Code 확장
- 창 폭 자동 감지는 Windows에서만 됩니다. 다른 OS에서는 `claudeLimits.displayMode`를 원하는 단계로 고정하세요.

## 빌드와 설치

컴파일 과정이 없는 순수 JavaScript입니다.

```
npx @vscode/vsce package --no-dependencies
code --install-extension claude-limits-bar-1.0.1.vsix
```

## 사용법

- 항목을 클릭하면 바로 새로고침합니다.
- VS Code에는 상태바 가운데 정렬 기능이 없어 위치를 추정합니다. 어긋나면 툴팁의 ← → 로 보정하세요.

## 설정

| 설정 | 기본값 | 설명 |
|---|---|---|
| `claudeLimits.displayMode` | `auto` | `auto`, `full`, `noBar`, `short`, `compact`, `minimal` |
| `claudeLimits.refreshMinutes` | `2` | 조회 간격(분). 창이 비활성 상태면 5배로 늘어납니다 |
| `claudeLimits.warningPercent` | `80` | 이 비율부터 주황색으로 표시 |
| `claudeLimits.centerOffset` | `0` | 위치 보정(px). 음수는 왼쪽 |
| `claudeLimits.claudePath` | 비어 있음 | `claude` 실행 파일 경로. 비우면 Claude Code 확장에 포함된 것을 사용 |
| `claudeLimits.debug` | `false` | 배치 계산을 출력 패널에 기록 |

## 동작 방식

설치된 Claude Code에 `get_usage` 요청을 보내 값을 읽습니다. 모델을 호출하지 않아 한도를 쓰지 않으며, 이 확장은 로그인 토큰을 읽지 않습니다. 실험적 기능이라 Claude Code 업데이트로 동작하지 않을 수 있습니다.

## 라이선스

MIT. 창 폭 측정에 [koffi](https://koffi.dev) (MIT)를 포함합니다.
