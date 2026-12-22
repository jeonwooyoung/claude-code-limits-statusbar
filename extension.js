'use strict';
const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fetchUsage } = require('./lib/usage');
const { layout, itemWidth, formatLeft } = require('./lib/layout');
const winsize = require('./lib/winsize');

const { t: tr } = vscode.l10n;
const errorText = (e) => (e.l10n ? tr(...e.l10n) : e.message);

const CLAUDE_EXT = 'anthropic.claude-code';
const FALLBACK_WIDTH = 1280;

function activate(context) {
  const out = vscode.window.createOutputChannel('Claude Limits Bar');
  const log = (m) => out.appendLine(`[${new Date().toLocaleTimeString()}] ${m}`);
  const cfg = () => vscode.workspace.getConfiguration('claudeLimits');
  const store = context.globalStorageUri.fsPath;
  fs.mkdirSync(store, { recursive: true });
  const cacheFile = path.join(store, 'usage.json');
  const lockFile = path.join(store, 'fetch.lock');

  // End of the left group: [spacer][spacer][5-hour][weekly]
  const mk = (id, name, pr) => {
    const it = vscode.window.createStatusBarItem(id, vscode.StatusBarAlignment.Left, pr);
    it.name = name;
    context.subscriptions.push(it);
    return it;
  };
  const pads = [mk('pad1', tr('Claude Limits: Spacer {0}', 1), -10000), mk('pad2', tr('Claude Limits: Spacer {0}', 2), -10001)];
  for (const p of pads) p.accessibilityInformation = { label: ' ' };
  const items = [mk('five', 'Claude Limits: 5-hour', -10002), mk('week', 'Claude Limits: Weekly', -10003)];
  for (const it of items) it.command = 'claudeLimits.refresh';

  const win = winsize.create(log);
  let usage = null, error = null, fetching = false, retryAt = 0, git = null, lastWidth = 0, lastLog = '';

  // ---------- Usage ----------
  function findClaude() {
    const custom = cfg().get('claudePath');
    if (custom) return custom;
    const exe = process.platform === 'win32' ? 'claude.exe' : 'claude';
    const roots = [];
    const ext = vscode.extensions.getExtension(CLAUDE_EXT);
    if (ext) roots.push(ext.extensionPath);
    // The local extension may be hidden in remote (WSL/SSH) windows, so also scan the install folder.
    const dir = path.join(os.homedir(), '.vscode', 'extensions');
    try {
      const ver = (n) => (n.match(/(\d+)\.(\d+)\.(\d+)/) || [0, 0, 0, 0]).slice(1).reduce((a, b) => a * 1e5 + Number(b), 0);
      roots.push(...fs.readdirSync(dir).filter((n) => n.startsWith(`${CLAUDE_EXT}-`))
        .sort((a, b) => ver(b) - ver(a)).map((n) => path.join(dir, n)));
    } catch { /* no such folder */ }
    for (const r of roots) {
      const p = path.join(r, 'resources', 'native-binary', exe);
      if (fs.existsSync(p)) return p;
    }
    throw new Error(tr('Could not find the Claude Code extension.'));
  }

  function claudeEnv() {
    const env = { ...process.env, DISABLE_AUTOUPDATER: '1' };
    for (const k of Object.keys(env)) if (/^(ELECTRON_|VSCODE_|CLAUDECODE$)/.test(k)) delete env[k];
    for (const v of vscode.workspace.getConfiguration('claudeCode').get('environmentVariables') || []) {
      if (v && v.name) env[v.name] = String(v.value ?? '');
    }
    return env;
  }

  // Share results through a file so that only one of several windows does the fetching.
  function readCache() {
    try {
      const u = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (u.fetchedAt > (usage?.fetchedAt || 0)) { usage = u; error = null; }
    } catch { /* not there yet */ }
  }
  function lock() {
    try {
      if (Date.now() - fs.statSync(lockFile).mtimeMs < 40000) return false;
      fs.unlinkSync(lockFile);
    } catch { /* no lock */ }
    try { fs.writeFileSync(lockFile, '', { flag: 'wx' }); return true; } catch { return false; }
  }

  async function refresh(force) {
    if (fetching) return;
    readCache();
    const now = Date.now();
    if (!force) {
      const every = Math.max(1, cfg().get('refreshMinutes')) * 60000 * (vscode.window.state.focused ? 1 : 5);
      const windowReset = usage && [usage.five, usage.week].some((w) => w?.resetsAt && w.resetsAt < now && usage.fetchedAt < w.resetsAt);
      if (now < retryAt || (usage && now - usage.fetchedAt < every && !windowReset)) return;
    }
    if (!lock()) return;
    fetching = true;
    try {
      usage = await fetchUsage({ command: findClaude(), env: claudeEnv(), cwd: store });
      error = null;
      retryAt = now + 60000;
      fs.writeFileSync(cacheFile, JSON.stringify(usage));
      log(`5h ${usage.five?.pct ?? '-'}% / 7d ${usage.week?.pct ?? '-'}%`);
    } catch (e) {
      error = errorText(e);
      if (e.code === 'NO_PLAN') usage = null;
      retryAt = now + 120000;
      log(`Fetch failed: ${error}`);
    } finally {
      fetching = false;
      try { fs.unlinkSync(lockFile); } catch { /* ignore */ }
      render();
    }
  }

  // ---------- Estimate the width of neighboring items ----------
  function leftWidth() {
    let w = 34 + (vscode.env.remoteName ? 60 : 0); // remote button
    const repos = git?.repositories || [];
    const file = vscode.window.activeTextEditor?.document.uri.fsPath || '';
    const repo = repos.find((r) => file.startsWith(r.rootUri.fsPath + path.sep)) || repos[0];
    if (repo) {
      const s = repo.state, h = s.HEAD || {};
      const name = h.name || (h.commit || '').slice(0, 8);
      const dirty = (s.workingTreeChanges.length || s.untrackedChanges?.length ? '*' : '') +
        (s.indexChanges.length ? '+' : '') + (s.mergeChanges.length ? '!' : '');
      const compact = (t) => itemWidth(t) - 8;
      // The repository name is only shown when there is more than one repository.
      if (repos.length > 1) w += compact(`$(repo) ${path.basename(repo.rootUri.fsPath)}`);
      w += compact(`$(git-branch) ${name}${dirty}`);
      if (h.upstream) w += compact(h.ahead || h.behind ? `$(sync) ${h.behind || 0}↓ ${h.ahead || 0}↑` : '$(sync)');
      else if (s.remotes.length) w += compact('$(cloud-upload)');
      w += 8;
    }
    let e = 0, warn = 0, info = 0;
    for (const [, ds] of vscode.languages.getDiagnostics()) for (const d of ds) {
      if (d.severity === 0) e++; else if (d.severity === 1) warn++; else if (d.severity === 2) info++;
    }
    return w + itemWidth(`$(error) ${e} $(warning) ${warn}${info ? ` $(info) ${info}` : ''}`);
  }
  function rightWidth() {
    let w = 34 + itemWidth('$(bell) Claude Code'); // notifications + Claude Code
    const ed = vscode.window.activeTextEditor;
    if (ed) {
      // Use a generous fixed width for line/column so the position does not jitter with the cursor.
      for (const t of ['Ln 8888, Col 88', 'Spaces: 4', 'UTF-8', 'CRLF', `$(json) ${ed.document.languageId}`]) w += itemWidth(t);
    }
    return w;
  }

  // ---------- Rendering ----------
  function measure() {
    let w = 0;
    try { w = win ? win.width(vscode.window.state.focused, vscode.workspace.name) : 0; } catch (e) { log(`Width measurement error: ${e.message}`); }
    const zoom = Math.pow(1.2, vscode.workspace.getConfiguration('window').get('zoomLevel') || 0);
    if (w > 100) lastWidth = w / zoom; // ignore the 0 of a minimized window
    return lastWidth || FALLBACK_WIDTH;
  }
  const put = (it, text) => {
    if (it._t === text) return;
    it._t = text;
    it.text = text;
    if (text) it.show(); else it.hide();
  };
  const color = (w) => {
    if (!w) return undefined;
    if (w.pct >= 100) return new vscode.ThemeColor('claudeLimits.full');
    return w.pct >= cfg().get('warningPercent') ? new vscode.ThemeColor('claudeLimits.warning') : undefined;
  };
  function tooltip() {
    const md = new vscode.MarkdownString('', true);
    md.isTrusted = { enabledCommands: ['claudeLimits.refresh', 'claudeLimits.nudgeLeft', 'claudeLimits.nudgeRight'] };
    const row = (n, w) => w
      ? `| ${n} | **${Math.floor(w.pct)}%** | ${w.resetsAt ? tr('in {0} ({1})', formatLeft(w.resetsAt, Date.now()), new Date(w.resetsAt).toLocaleString(vscode.env.language, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) : '–'} |\n`
      : `| ${n} | – | – |\n`;
    if (usage) {
      md.appendMarkdown(`| Claude Code | ${tr('Used')} | ${tr('Resets')} |\n|---|---|---|\n${row('5-hour limit', usage.five)}${row('Weekly limit', usage.week)}`);
      md.appendMarkdown(`\n${tr('As of {0}', new Date(usage.fetchedAt).toLocaleTimeString(vscode.env.language))}\n\n`);
    }
    if (error) { md.appendMarkdown('$(warning) '); md.appendText(error); md.appendMarkdown('\n\n'); }
    md.appendMarkdown(`[${tr('Refresh')}](command:claudeLimits.refresh) · ${tr('Position')} [←](command:claudeLimits.nudgeLeft) [→](command:claudeLimits.nudgeRight)`);
    return md;
  }

  function place() {
    if (!usage) return;
    const c = cfg();
    const o = { width: measure(), left: leftWidth(), right: rightWidth(), five: usage.five, week: usage.week,
      now: Date.now(), offset: c.get('centerOffset'), mode: c.get('displayMode') };
    const r = layout(o);
    pads.forEach((p, i) => put(p, r.spacers[i]));
    items.forEach((it, i) => put(it, r.texts[i]));
    const line = `width ${Math.round(o.width)} left ${Math.round(o.left)} right ${Math.round(o.right)} -> ${r.tier}, x=${Math.round(r.x)}, content ${Math.round(r.contentWidth)}`;
    if (line !== lastLog) { lastLog = line; if (c.get('debug')) log(line); }
  }
  function render() {
    if (!usage) {
      pads.forEach((p) => put(p, ''));
      put(items[0], error ? '$(warning) Claude limits' : '$(loading~spin) Claude limits');
      put(items[1], '');
      items[0].color = undefined;
    } else {
      items[0].color = color(usage.five);
      items[1].color = color(usage.week);
      place();
    }
    const t = tooltip();
    for (const it of items) it.tooltip = t;
  }

  // ---------- Commands / events ----------
  const nudge = (d) => cfg().update('centerOffset', (cfg().get('centerOffset') || 0) + d, vscode.ConfigurationTarget.Global);
  context.subscriptions.push(out,
    vscode.commands.registerCommand('claudeLimits.refresh', () => { win?.reset(); return refresh(true); }),
    vscode.commands.registerCommand('claudeLimits.nudgeLeft', () => nudge(-10)),
    vscode.commands.registerCommand('claudeLimits.nudgeRight', () => nudge(10)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('claudeLimits') || e.affectsConfiguration('window')) render();
    }),
    vscode.window.onDidChangeWindowState((s) => { if (s.focused) setTimeout(() => refresh(false), 300); }),
    vscode.window.onDidChangeActiveTextEditor(place),
    vscode.languages.onDidChangeDiagnostics(place));

  const gitExt = vscode.extensions.getExtension('vscode.git');
  gitExt?.activate().then((x) => {
    git = x.getAPI(1);
    const hook = (r) => context.subscriptions.push(r.state.onDidChange(place));
    git.repositories.forEach(hook);
    context.subscriptions.push(git.onDidOpenRepository((r) => { hook(r); place(); }), git.onDidCloseRepository(place));
    place();
  }).then(undefined, () => {});

  // The API has no window-resize event, so poll the width cheaply.
  let tick = 0;
  const sizeTimer = setInterval(() => {
    if (!usage || (!vscode.window.state.focused && ++tick % 5)) return;
    const before = lastWidth;
    if (measure() !== before) place();
  }, 200);
  const usageTimer = setInterval(() => { refresh(false); render(); }, 20000);
  context.subscriptions.push({ dispose() { clearInterval(sizeTimer); clearInterval(usageTimer); } });

  readCache();
  render();
  refresh(false);
}

module.exports = { activate, deactivate() {} };
