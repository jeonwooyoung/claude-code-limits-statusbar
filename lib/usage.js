'use strict';
// Reads the plan limits by sending a get_usage control request to the Claude Code executable.
// No model call is made, so no usage is spent, and only Claude Code touches the login token.
const { spawn } = require('child_process');

const ARGS = ['--print', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--no-session-persistence', '--strict-mcp-config', '--setting-sources', ''];

/** Error whose message extension.js can translate. */
function fail(message, ...args) {
  const e = new Error(message.replace(/\{(\d)\}/g, (_, i) => args[i]));
  e.l10n = [message, ...args];
  return e;
}

function parseWindow(w) {
  if (!w || typeof w.utilization !== 'number') return null;
  const t = Date.parse(w.resets_at || '');
  return { pct: w.utilization, resetsAt: Number.isNaN(t) ? null : t };
}

function parseUsage(r) {
  if (!r.rate_limits_available) {
    const e = fail('Not signed in with a Claude subscription.');
    e.code = 'NO_PLAN';
    throw e;
  }
  if (!r.rate_limits) throw fail('The server returned no usage data.');
  const five = parseWindow(r.rate_limits.five_hour), week = parseWindow(r.rate_limits.seven_day);
  if (!five && !week) throw fail('The response has no 5-hour or weekly values.');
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
    const timer = setTimeout(() => finish(reject, fail('Claude Code timed out.')), timeoutMs);
    child.on('error', (e) => finish(reject, e));
    child.stdin.on('error', () => {});
    child.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    child.on('close', (c) => finish(reject, fail('Claude Code exited (code {0}). {1}', String(c), err.trim())));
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
        if (m.response.subtype !== 'success') return finish(reject, new Error(m.response.error || 'get_usage failed'));
        try { finish(resolve, parseUsage(m.response.response)); } catch (e) { finish(reject, e); }
      }
    });
    child.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'usage',
      request: { subtype: 'get_usage', skip_behaviors: true } }) + '\n');
  });
}

module.exports = { fetchUsage, parseUsage };
