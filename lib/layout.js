'use strict';
// Pure calculations: text width estimates, tier selection, and spacers for centering.
// The VS Code API offers neither center alignment nor the window width, so this works in CSS px.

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

/** Width of a status bar label in px. $(icon) is 16px, $(claude-limits-bar-N) is 48px. */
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

/** The [5-hour, weekly] texts of one tier. Earlier tiers carry more information. */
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
 * @param o.width window width (CSS px)  @param o.left/right width taken by other items
 * Picks the most informative tier that fits and places it at the window center.
 * It shifts off center only as far as needed to avoid its neighbors.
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
 * Builds spacers from blank icons (1-512px). VS Code trims plain spaces, and their width varies by font.
 * One item is clipped at 40vw, so the gap is split in two.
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
