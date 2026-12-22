'use strict';
// Claude Code 실행 파일에 get_usage 제어 요청을 보내 플랜 한도를 읽는다.
// 모델 호출이 없어 사용량을 쓰지 않고, 로그인 토큰은 Claude Code만 다룬다.
const { spawn } = require('child_process');

const ARGS = ['--print', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--no-session-persistence', '--strict-mcp-config', '--setting-sources', ''];

function parseWindow(w) {
  if (!w || typeof w.utilization !== 'number') return null;
  const t = Date.parse(w.resets_at || '');
  return { pct: w.utilization, resetsAt: Number.isNaN(t) ? null : t };
}

function parseUsage(r) {
  if (!r.rate_limits_available) {
    const e = new Error('Claude 구독 계정으로 로그인되어 있지 않습니다.');
    e.code = 'NO_PLAN';
    throw e;
  }
  if (!r.rate_limits) throw new Error('서버에서 사용량을 받지 못했습니다.');
  const five = parseWindow(r.rate_limits.five_hour), week = parseWindow(r.rate_limits.seven_day);
  if (!five && !week) throw new Error('응답에 5-hour / Weekly 값이 없습니다.');
  return { five, week, plan: r.subscription_type || null, fetchedAt: Date.now() };
}

function fetchUsage({ command, env, cwd, timeoutMs = 30000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ARGS, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '', err = '', done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.stdin.destroy();
      child.kill();
      fn(v);
    };
    const timer = setTimeout(() => finish(reject, new Error('Claude Code 응답 시간 초과')), timeoutMs);
    child.on('error', (e) => finish(reject, e));
    child.stdin.on('error', () => {});
    child.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    child.on('close', (c) => finish(reject, new Error(`Claude Code가 종료되었습니다 (code ${c}). ${err.trim()}`)));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while (!done && (i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (m.type !== 'control_response' || m.response?.request_id !== 'usage') continue;
        if (m.response.subtype !== 'success') return finish(reject, new Error(m.response.error || 'get_usage 실패'));
        try { finish(resolve, parseUsage(m.response.response)); } catch (e) { finish(reject, e); }
      }
    });
    child.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'usage',
      request: { subtype: 'get_usage', skip_behaviors: true } }) + '\n');
  });
}

module.exports = { fetchUsage, parseUsage };
