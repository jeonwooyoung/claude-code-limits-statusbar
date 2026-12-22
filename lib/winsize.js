'use strict';
// Windows: 이 VS Code 창의 클라이언트 폭을 user32로 읽는다 (읽기 전용, 별도 프로세스 없음).
const path = require('path');

function create(log) {
  if (process.platform !== 'win32') return null;
  let api;
  try {
    const koffi = require(path.join(__dirname, '..', 'vendor', 'node_modules', 'koffi'));
    const u = koffi.load('user32.dll');
    koffi.struct('CLB_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    api = {
      foreground: u.func('intptr_t __stdcall GetForegroundWindow()'),
      find: u.func('intptr_t __stdcall FindWindowExW(intptr_t p, intptr_t after, str16 cls, str16 title)'),
      pid: u.func('uint32 __stdcall GetWindowThreadProcessId(intptr_t h, _Out_ uint32 *pid)'),
      rect: u.func('int __stdcall GetClientRect(intptr_t h, _Out_ CLB_RECT *r)'),
      dpi: u.func('uint32 __stdcall GetDpiForWindow(intptr_t h)'),
      isWindow: u.func('int __stdcall IsWindow(intptr_t h)'),
      visible: u.func('int __stdcall IsWindowVisible(intptr_t h)'),
      text: u.func('int __stdcall GetWindowTextW(intptr_t h, void *buf, int n)'),
      dpiCtx: u.func('intptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t c)')
    };
  } catch (e) {
    log(`창 폭 측정 불가: ${e.message}`);
    return null;
  }
  const pids = new Set([process.ppid, Number(process.env.VSCODE_PID)].filter(Boolean));
  let hwnd = 0;

  const pidOf = (h) => { const p = [0]; api.pid(h, p); return p[0]; };
  const title = (h) => { const b = Buffer.alloc(1024); const n = api.text(h, b, 512); return b.toString('utf16le', 0, n * 2); };
  function candidates() {
    const out = [];
    for (let h = 0, i = 0; i < 2000 && (h = api.find(0, h, 'Chrome_WidgetWin_1', null)); i++) {
      if (api.visible(h) && pids.has(pidOf(h))) out.push(h);
    }
    return out;
  }

  /** 여러 창이 떠 있어도 이 확장 호스트가 속한 창을 고른다. */
  function acquire(focused, name) {
    const all = candidates();
    const named = name ? all.filter((h) => title(h).includes(name)) : [];
    const fg = Number(api.foreground());
    if (named.length === 1) hwnd = named[0];
    else if (focused && all.some((h) => Number(h) === fg)) hwnd = fg;
    else if (all.length === 1) hwnd = all[0];
    if (hwnd) log(`창 찾음: hwnd=${hwnd} (후보 ${all.length}개)`);
  }

  return {
    reset() { hwnd = 0; },
    /** CSS px 폭(확대/축소 적용 전). 모르면 0. */
    width(focused, name) {
      if (hwnd && !api.isWindow(hwnd)) hwnd = 0;
      if (!hwnd) acquire(focused, name);
      if (!hwnd) return 0;
      const old = api.dpiCtx(-4); // PER_MONITOR_AWARE_V2
      try {
        const r = {};
        if (!api.rect(hwnd, r)) return 0;
        return (r.right - r.left) / ((api.dpi(hwnd) || 96) / 96);
      } finally {
        if (old) api.dpiCtx(old);
      }
    }
  };
}

module.exports = { create };
