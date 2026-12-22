'use strict';
// 순수 계산 모듈: 텍스트 폭 추정, 단계(tier) 선택, 가운데 정렬용 여백 계산.
// VS Code API에는 "가운데" 정렬도, 창 폭도 없어서 CSS px 단위로 직접 계산한다.

const FONT_PX = 12;
const ICON_PX = 16;
const ITEM_PAD = 16; // label margin 3+3, padding 5+5
const BAR_PX = 48;

// Segoe UI advance widths (1/2048 em)
const W = {
  ' ': 561, '%': 1675, '-': 819, ':': 444, '.': 444, '·': 444, '/': 797, '_': 850, '*': 854, '+': 1401, '!': 582,
  '(': 618, ')': 618, '{': 618, '}': 618, '#': 1210, ',': 444, '↑': 1024, '↓': 1024,
  a: 1042, b: 1204, c: 946, d: 1206, e: 1071, f: 641, g: 1206, h: 1158, i: 496, j: 496, k: 1018, l: 496, m: 1764,
  n: 1158, o: 1200, p: 1204, q: 1206, r: 712, s: 869, t: 694, u: 1158, v: 981, w: 1480, x: 940, y: 991, z: 927,
  A: 1321, B: 1174, C: 1268, D: 1436, E: 1036, F: 1000, G: 1407, H: 1454, I: 545, J: 731, K: 1190, L: 964, M: 1839,
  N: 1532, O: 1544, P: 1147, Q: 1544, R: 1225, S: 1087, T: 1073, U: 1407, V: 1272, W: 1913, X: 1208, Y: 1133, Z: 1168
};

/** 상태바 라벨의 폭(px). $(icon)은 16px, $(claude-limits-bar-N)은 48px. */
function textWidth(s) {
  let px = 0;
  const rest = s.replace(/\$\(([a-z0-9-~]+)\)/gi, (_, id) => {
    px += id.startsWith('claude-limits-bar') ? BAR_PX : ICON_PX;
    return '';
  });
  for (const ch of rest) {
    const cp = ch.codePointAt(0);
    const em = ch >= '0' && ch <= '9' ? 1104 : W[ch] || (cp >= 0x1100 ? 1880 : 1100);
    px += (em / 2048) * FONT_PX;
  }
  return px;
}

const itemWidth = (s) => textWidth(s) + ITEM_PAD;

function formatLeft(resetsAt, now) {
  if (!resetsAt) return '';
  const min = Math.max(0, Math.ceil((resetsAt - now) / 60000));
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

const barIcon = (pct) => {
  let step = Math.round(pct / 5) * 5;
  if (pct > 0 && step === 0) step = 5;
  if (pct < 100 && step === 100) step = 95;
  return `$(claude-limits-bar-${Math.min(100, Math.max(0, step))})`;
};

const TIERS = ['full', 'noBar', 'short', 'compact', 'minimal'];

/** 한 단계의 [5시간, 주간] 텍스트. 앞쪽일수록 정보가 많다. */
function tierTexts(tier, five, week, now) {
  const one = (w, long, short) => {
    if (!w) return tier === 'minimal' ? '–' : `${tier === 'full' || tier === 'noBar' ? long : short} –`;
    const pct = `${Math.floor(w.pct)}%`;
    const left = formatLeft(w.resetsAt, now);
    switch (tier) {
      case 'full': return `${long} ${barIcon(w.pct)} ${pct}${left ? ` in ${left}` : ''}`;
      case 'noBar': return `${long} ${pct}${left ? ` in ${left}` : ''}`;
      case 'short': return `${short} ${pct}${left ? ` (${left})` : ''}`;
      case 'compact': return `${short} ${pct}`;
      default: return pct;
    }
  };
  return [one(five, '5-hour limit', '5h'), one(week, 'Weekly limit', '7d')];
}

/**
 * @param o.width 창 폭(CSS px)  @param o.left/right 다른 항목들이 차지하는 폭
 * 들어가는 단계 중 정보가 가장 많은 것을 고르고, 창 중앙에 놓는다.
 * 옆 항목과 겹칠 때만 겹치지 않을 만큼 밀린다.
 */
function layout(o) {
  const candidates = o.mode && o.mode !== 'auto' ? [o.mode] : TIERS;
  const lo = o.left, hi = o.width - o.right;
  let texts, cw, tier;
  for (tier of candidates) {
    texts = tierTexts(tier, o.five, o.week, o.now);
    cw = itemWidth(texts[0]) + itemWidth(texts[1]);
    if (cw <= hi - lo) break;
  }
  const centered = o.width / 2 - cw / 2 + (o.offset || 0);
  const x = Math.max(lo, Math.min(centered, hi - cw));
  return { tier, texts, contentWidth: cw, x, spacers: spacers(x - lo, o.width) };
}

/**
 * 여백을 빈 아이콘(1~512px) 조합으로 만든다. 공백 문자는 VS Code가 잘라내고 폭도 글꼴마다 다르다.
 * 항목 하나는 40vw로 잘리므로 둘로 나눈다.
 */
function spacers(gap, width) {
  const mk = (px) => {
    let n = Math.round(px - ITEM_PAD), s = '';
    for (let g = 512; g >= 1; g /= 2) while (n >= g) { s += `$(claude-limits-gap-${g})`; n -= g; }
    return s;
  };
  const max = width * 0.38;
  return gap <= max ? [mk(gap), ''] : [mk(max), mk(gap - max)];
}

module.exports = { textWidth, itemWidth, formatLeft, tierTexts, layout, TIERS };
