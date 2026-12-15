// Blueprint Lens: the C4 workspace page. A small, dependency-free shell with
// one tab per C4 zoom level and supporting view. Each view is a complete,
// already verified native Viewer stored gzip-compressed and opened on demand
// in a sandboxed srcdoc frame, so every Viewer feature keeps working unchanged.

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/[\u2028\u2029]/g, (character) => (character === '\u2028' ? '\\u2028' : '\\u2029'));
}

const MARK = '<svg class="ws-mark" viewBox="0 0 400 360" aria-hidden="true"><rect x="24" y="20" width="250" height="220" rx="36" fill="#0856F5"/><path d="M24 93h250M24 166h250M107 20v220M190 20v220" stroke="#fff" stroke-opacity=".3" stroke-width="6"/><circle cx="252" cy="212" r="78" fill="#fff" fill-opacity=".9" stroke="#1DBBB7" stroke-width="28"/><path d="M312 272 366 326" stroke="#1DBBB7" stroke-width="36" stroke-linecap="round"/></svg>';

const STYLE = `
:root { color-scheme: light dark; --brand: #0856F5; --teal: #1DBBB7; }
html[data-theme="light"] { --bg: #f6f8fb; --panel: #ffffff; --ink: #0f172a; --muted: #5b6475; --line: #dde3ec; --soft: #eef3fb; --tab: #ffffff; --tab-active: #0856F5; --tab-active-ink: #ffffff; --empty: #b8c0cc; --code: #f1f4f9; }
html[data-theme="dark"] { --bg: #070b14; --panel: #0d1422; --ink: #e6ebf3; --muted: #97a3b6; --line: #1f2a3c; --soft: #111b2c; --tab: #0d1422; --tab-active: #3d7bff; --tab-active-ink: #ffffff; --empty: #4b5567; --code: #0a111d; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--bg); color: var(--ink); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; }
button { font: inherit; color: inherit; }
.ws-header { display: flex; align-items: center; gap: 12px; padding: 14px 22px 10px; }
.ws-mark { width: 30px; height: 27px; flex: none; }
.ws-heading { min-width: 0; flex: 1; }
.ws-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ws-subtitle { margin: 2px 0 0; color: var(--muted); font-size: 12.5px; }
.ws-kicker { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .08em; font-weight: 600; }
.ws-theme { border: 1px solid var(--line); background: var(--panel); border-radius: 999px; padding: 6px 12px; cursor: pointer; font-size: 12.5px; }
.ws-tabs { display: flex; flex-wrap: wrap; align-items: stretch; gap: 6px; padding: 4px 22px 10px; border-bottom: 1px solid var(--line); }
.ws-group { display: flex; gap: 6px; align-items: stretch; }
.ws-group + .ws-group { padding-left: 10px; margin-left: 4px; border-left: 1px solid var(--line); }
.ws-tab { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 112px; padding: 7px 12px 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--tab); cursor: pointer; text-align: left; }
.ws-tab:hover { border-color: var(--tab-active); }
.ws-tab:focus-visible, .ws-chip:focus-visible, .ws-copy:focus-visible, .ws-crumb:focus-visible, .ws-theme:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
.ws-tab[aria-selected="true"] { background: var(--tab-active); border-color: var(--tab-active); color: var(--tab-active-ink); }
.ws-tab-level { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; opacity: .8; }
.ws-tab-label { font-weight: 600; font-size: 13px; }
.ws-tab-state { font-size: 11px; opacity: .75; }
.ws-tab[data-empty="true"]:not([aria-selected="true"]) .ws-tab-label { color: var(--muted); }
.ws-tab[data-empty="true"] .ws-tab-state::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; border: 1px solid currentColor; margin-right: 5px; vertical-align: 1px; }
.ws-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 8px 22px; min-height: 42px; border-bottom: 1px solid var(--line); background: var(--soft); }
.ws-bar:empty { display: none; }
.ws-trail, .ws-picker, .ws-zooms { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.ws-trail-label, .ws-zooms-label, .ws-picker-label { color: var(--muted); font-size: 12px; }
.ws-crumb { border: 0; background: none; padding: 2px 4px; color: var(--brand); cursor: pointer; font-size: 12.5px; text-decoration: underline; text-underline-offset: 2px; }
html[data-theme="dark"] .ws-crumb { color: #7fa6ff; }
.ws-crumb[aria-current="page"] { color: var(--ink); text-decoration: none; cursor: default; font-weight: 600; }
.ws-sep { color: var(--muted); }
.ws-chip { border: 1px solid var(--line); background: var(--panel); border-radius: 999px; padding: 3px 10px; cursor: pointer; font-size: 12.5px; }
.ws-chip[aria-pressed="true"] { border-color: var(--tab-active); color: var(--tab-active); font-weight: 600; }
.ws-stage { position: relative; flex: 1; min-height: 560px; }
.ws-frame { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: var(--bg); }
.ws-frame[hidden] { display: none; }
.ws-loading { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); }
.ws-empty { max-width: 760px; margin: 40px auto; padding: 28px 30px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; }
.ws-empty h2 { margin: 4px 0 8px; font-size: 20px; }
.ws-empty p { margin: 6px 0; color: var(--muted); }
.ws-prompt { margin: 18px 0 0; }
.ws-prompt-label { font-weight: 600; font-size: 13px; margin-bottom: 6px; }
.ws-prompt-box { display: flex; gap: 10px; align-items: stretch; }
.ws-prompt-text { flex: 1; margin: 0; padding: 12px 14px; background: var(--code); border: 1px solid var(--line); border-radius: 10px; font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-word; }
.ws-copy { flex: none; align-self: flex-start; border: 1px solid var(--tab-active); background: var(--tab-active); color: var(--tab-active-ink); border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: 600; }
.ws-copy[data-copied="true"] { background: var(--teal); border-color: var(--teal); }
.ws-footer { padding: 6px 22px 10px; color: var(--muted); font-size: 11.5px; border-top: 1px solid var(--line); }
.ws-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 720px) { .ws-tab { min-width: 0; } .ws-group + .ws-group { border-left: 0; padding-left: 0; margin-left: 0; } .ws-header, .ws-tabs, .ws-bar, .ws-footer { padding-left: 12px; padding-right: 12px; } }
@media print { .ws-tabs, .ws-bar, .ws-theme { display: none; } }
`;

// Runs inside each sandboxed Viewer copy: hides the standalone footer, turns
// zoomable boxes into links to deeper views and follows the page theme.
const BRIDGE = `(()=>{
  const config = __CONFIG__;
  const root = document.documentElement;
  root.dataset.hosted = 'workspace';
  const style = document.createElement('style');
  style.textContent = '.page-feedback{display:none!important}[data-c4-zoom]{cursor:zoom-in}'
    + '.c4-zoom-badge rect{fill:#0856F5}.c4-zoom-badge text{fill:#fff;font:600 8.5px system-ui,-apple-system,sans-serif;pointer-events:none}'
    + '[data-c4-zoom]:hover .c4-zoom-badge rect{fill:#1DBBB7}';
  document.head.append(style);
  const svgNs = 'http://www.w3.org/2000/svg';
  const marked = [];
  for (const link of config.zoom) {
    document.querySelectorAll('svg [data-node-id="' + CSS.escape(link.node) + '"]').forEach((element) => {
      element.setAttribute('data-c4-zoom', link.view);
      const title = document.createElementNS(svgNs, 'title');
      title.textContent = 'Zoom in: ' + link.label;
      element.prepend(title);
      marked.push(element);
    });
  }
  // A visible badge on the box's lower edge tells readers which boxes open a deeper level.
  const badge = () => {
    for (const element of marked) {
      if (element.querySelector('.c4-zoom-badge') || !element.getBBox) continue;
      let box;
      try { box = element.getBBox(); } catch (_) { continue; }
      if (!box || !box.width) continue;
      const group = document.createElementNS(svgNs, 'g');
      group.setAttribute('class', 'c4-zoom-badge');
      group.setAttribute('aria-hidden', 'true');
      group.setAttribute('transform', 'translate(' + (box.x + box.width - 60) + ' ' + (box.y + box.height - 8) + ')');
      const rect = document.createElementNS(svgNs, 'rect');
      rect.setAttribute('width', '54'); rect.setAttribute('height', '16'); rect.setAttribute('rx', '8');
      const text = document.createElementNS(svgNs, 'text');
      text.setAttribute('x', '27'); text.setAttribute('y', '11.4'); text.setAttribute('text-anchor', 'middle');
      text.textContent = 'Zoom in \\u203A';
      group.append(rect, text);
      element.append(group);
    }
  };
  if (document.readyState === 'complete') badge(); else addEventListener('load', badge, { once: true });
  let down = null;
  addEventListener('pointerdown', (event) => { down = { x: event.clientX, y: event.clientY }; }, true);
  addEventListener('click', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
    const target = event.target.closest && event.target.closest('[data-c4-zoom]');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    parent.postMessage({ kind: 'blueprint-lens-c4-zoom', token: config.token, view: target.getAttribute('data-c4-zoom') }, '*');
  }, true);
  addEventListener('message', (event) => {
    const data = event.data;
    if (event.source !== parent || !data || data.kind !== 'blueprint-lens-c4-host' || data.token !== config.token) return;
    if (data.theme === 'light' || data.theme === 'dark') root.dataset.theme = data.theme;
  });
  const ready = () => parent.postMessage({ kind: 'blueprint-lens-c4-ready', token: config.token }, '*');
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
})();`;

const SCRIPT = `(()=>{
  const data = JSON.parse(document.getElementById('blueprint-lens-c4-data').textContent);
  const BRIDGE = ${JSON.stringify(BRIDGE)};
  const root = document.documentElement;
  const tabs = document.getElementById('ws-tabs');
  const bar = document.getElementById('ws-bar');
  const stage = document.getElementById('ws-stage');
  const status = document.getElementById('ws-status');
  const views = new Map(data.views.map((view) => [view.id, view]));
  const slots = new Map(data.slots.map((slot) => [slot.id, slot]));
  const viewsBySlot = new Map(data.slots.map((slot) => [slot.id, data.views.filter((view) => view.slot === slot.id)]));
  const frames = new Map();
  const tokens = new Map();
  const chosen = new Map();
  let activeSlot = null;
  let trail = [];

  function themeNow() { return root.dataset.theme === 'dark' ? 'dark' : 'light'; }
  function setTheme(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem('blueprint-lens-theme', theme); } catch (_) {}
    document.getElementById('ws-theme').textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
    for (const [id, frame] of frames) send(id, frame);
  }
  function send(id, frame) {
    if (!frame.dataset.ready) return;
    frame.contentWindow.postMessage({ kind: 'blueprint-lens-c4-host', token: tokens.get(id), theme: themeNow() }, '*');
  }
  function inflate(view) {
    if (view.html) return Promise.resolve(view.html);
    const bytes = Uint8Array.from(atob(view.htmlGzip), (character) => character.charCodeAt(0));
    return view.inflating || (view.inflating = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then((html) => (view.html = html)));
  }
  function frameFor(view) {
    if (frames.has(view.id)) return frames.get(view.id);
    const frame = document.createElement('iframe');
    frame.className = 'ws-frame';
    frame.title = view.title;
    frame.dataset.view = view.id;
    frame.setAttribute('sandbox', 'allow-scripts allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox');
    const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    tokens.set(view.id, token);
    const zoom = view.zoom.map((link) => ({ node: link.node, view: link.view, label: views.get(link.view) ? views.get(link.view).label : link.view }));
    const script = '<script>' + BRIDGE.replace('__CONFIG__', JSON.stringify({ token, zoom })) + '<\\/script>';
    frames.set(view.id, frame);
    stage.append(frame);
    inflate(view).then((html) => {
      const end = html.toLowerCase().lastIndexOf('</body>');
      frame.srcdoc = end < 0 ? html + script : html.slice(0, end) + script + html.slice(end);
    }, () => { status.textContent = 'This view could not be opened in this browser.'; });
    return frame;
  }
  addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message.kind !== 'string') return;
    const entry = [...frames].find(([, frame]) => frame.contentWindow === event.source);
    if (!entry || tokens.get(entry[0]) !== message.token) return;
    if (message.kind === 'blueprint-lens-c4-ready') {
      entry[1].dataset.ready = 'true';
      send(entry[0], entry[1]);
      if (!entry[1].hidden) document.getElementById('ws-loading')?.remove();
    } else if (message.kind === 'blueprint-lens-c4-zoom' && views.has(message.view)) {
      openView(message.view, { from: entry[0] });
    }
  });

  function element(tag, attributes, children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes || {})) {
      if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    for (const child of children || []) node.append(child);
    return node;
  }

  function renderTabs() {
    tabs.textContent = '';
    const groups = [
      ['Zoom levels', data.slots.filter((slot) => slot.level)],
      ['Supporting views', data.slots.filter((slot) => !slot.level)],
    ];
    for (const [name, list] of groups) {
      const group = element('div', { class: 'ws-group', role: 'presentation', 'aria-label': name });
      for (const slot of list) {
        const count = viewsBySlot.get(slot.id).length;
        const tab = element('button', {
          class: 'ws-tab', role: 'tab', id: 'tab-' + slot.id, 'data-slot': slot.id, 'data-empty': count ? 'false' : 'true',
          'aria-selected': slot.id === activeSlot ? 'true' : 'false', 'aria-controls': 'ws-stage', tabindex: slot.id === activeSlot ? '0' : '-1',
          onclick: () => openSlot(slot.id, { resetTrail: true }),
        }, [
          element('span', { class: 'ws-tab-level', text: slot.level ? slot.level : 'View' }),
          element('span', { class: 'ws-tab-label', text: slot.label }),
          element('span', { class: 'ws-tab-state', text: count ? (count === 1 ? '1 view' : count + ' views') : 'Not generated' }),
        ]);
        group.append(tab);
      }
      tabs.append(group);
    }
  }
  tabs.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const order = data.slots.map((slot) => slot.id);
    let index = order.indexOf(activeSlot);
    index = event.key === 'Home' ? 0 : event.key === 'End' ? order.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length;
    event.preventDefault();
    openSlot(order[index], { resetTrail: true });
    document.getElementById('tab-' + order[index]).focus();
  });

  function slotName(slot) { return (slot.level ? slot.level + ' ' : '') + slot.label; }

  function renderBar(view) {
    bar.textContent = '';
    if (trail.length > 1) {
      const nav = element('nav', { class: 'ws-trail', 'aria-label': 'Zoom path' }, [element('span', { class: 'ws-trail-label', text: 'Path:' })]);
      trail.forEach((id, index) => {
        const item = views.get(id);
        const slot = slots.get(item.slot);
        if (index) nav.append(element('span', { class: 'ws-sep', 'aria-hidden': 'true', text: '›' }));
        const current = index === trail.length - 1;
        nav.append(element('button', {
          class: 'ws-crumb', text: (slot.level || slot.label) + ' · ' + item.label, ...(current ? { 'aria-current': 'page' } : {}),
          onclick: () => { if (!current) { trail = trail.slice(0, index + 1); openView(id, { keepTrail: true }); } },
        }));
      });
      bar.append(nav);
    }
    const siblings = viewsBySlot.get(view.slot);
    if (siblings.length > 1) {
      const picker = element('div', { class: 'ws-picker', role: 'group', 'aria-label': 'Views in this tab' }, [element('span', { class: 'ws-picker-label', text: 'Views:' })]);
      for (const item of siblings) {
        picker.append(element('button', { class: 'ws-chip', 'aria-pressed': item.id === view.id ? 'true' : 'false', text: item.label, onclick: () => openView(item.id, { resetTrail: true }) }));
      }
      bar.append(picker);
    }
    if (view.zoom.length) {
      const zooms = element('div', { class: 'ws-zooms', role: 'group', 'aria-label': 'Zoom in' }, [element('span', { class: 'ws-zooms-label', text: 'Zoom in:' })]);
      for (const link of view.zoom) {
        const target = views.get(link.view);
        const slot = slots.get(target.slot);
        zooms.append(element('button', { class: 'ws-chip', 'data-zoom-view': target.id, text: target.label + ' → ' + (slot.level || slot.label), onclick: () => openView(target.id, { from: view.id }) }));
      }
      bar.append(zooms);
    }
  }

  function showEmpty(slot) {
    bar.textContent = '';
    for (const frame of frames.values()) frame.hidden = true;
    document.getElementById('ws-loading')?.remove();
    stage.querySelector('.ws-empty')?.remove();
    const pending = data.pending.filter((item) => item.slot === slot.id);
    const prompts = pending.length ? pending : [{ label: '', prompt: slot.prompt }];
    const panel = element('section', { class: 'ws-empty', 'aria-labelledby': 'ws-empty-title' }, [
      element('div', { class: 'ws-kicker', text: (slot.level ? slot.level + ' · ' : '') + 'Not generated yet' }),
      element('h2', { id: 'ws-empty-title', text: slot.label }),
      element('p', { text: slot.summary }),
      element('p', { text: 'Best for: ' + slot.audience }),
    ]);
    for (const item of prompts) {
      const text = element('pre', { class: 'ws-prompt-text', text: item.prompt });
      const copy = element('button', { class: 'ws-copy', type: 'button', text: 'Copy prompt' });
      copy.addEventListener('click', () => copyText(item.prompt, copy, text));
      panel.append(element('div', { class: 'ws-prompt' }, [
        element('div', { class: 'ws-prompt-label', text: item.label ? 'Ask your agent (' + item.label + '):' : 'Ask your agent:' }),
        element('div', { class: 'ws-prompt-box' }, [text, copy]),
      ]));
    }
    stage.append(panel);
    status.textContent = slot.label + ' is not generated yet. A prompt to create it is ready to copy.';
  }

  function copyText(value, button, source) {
    const done = () => { button.textContent = 'Copied'; button.dataset.copied = 'true'; setTimeout(() => { button.textContent = 'Copy prompt'; delete button.dataset.copied; }, 1800); };
    const fallback = () => {
      const range = document.createRange(); range.selectNodeContents(source);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
      try { if (document.execCommand('copy')) { done(); return; } } catch (_) {}
      button.textContent = 'Press Ctrl+C';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(done, fallback); else fallback();
  }

  function setHash(value) {
    if (location.hash.slice(1) !== value) history.replaceState(null, '', '#' + value);
  }

  function openSlot(slotId, options) {
    const slot = slots.get(slotId);
    if (!slot) return;
    const list = viewsBySlot.get(slotId);
    if (!list.length) {
      activeSlot = slotId;
      trail = [];
      renderTabs();
      showEmpty(slot);
      setHash('tab=' + slotId);
      return;
    }
    openView(chosen.get(slotId) || list[0].id, options);
  }

  function openView(id, options) {
    options = options || {};
    const view = views.get(id);
    if (!view) return;
    if (options.from) {
      const at = trail.indexOf(options.from);
      trail = (at >= 0 ? trail.slice(0, at + 1) : [options.from]).concat(id);
    } else if (!options.keepTrail) {
      trail = [id];
    }
    activeSlot = view.slot;
    chosen.set(view.slot, id);
    renderTabs();
    renderBar(view);
    stage.querySelector('.ws-empty')?.remove();
    const frame = frameFor(view);
    for (const other of frames.values()) other.hidden = other !== frame;
    if (!frame.dataset.ready && !document.getElementById('ws-loading')) stage.append(element('div', { class: 'ws-loading', id: 'ws-loading', text: 'Opening ' + view.label + '…' }));
    if (frame.dataset.ready) document.getElementById('ws-loading')?.remove();
    const slot = slots.get(view.slot);
    status.textContent = slotName(slot) + ': ' + view.label;
    document.title = view.label + ' · ' + data.title;
    setHash('view=' + encodeURIComponent(id));
  }

  document.getElementById('ws-theme').addEventListener('click', () => setTheme(themeNow() === 'dark' ? 'light' : 'dark'));
  setTheme(themeNow());
  function fromHash() {
    const hash = location.hash.slice(1);
    if (hash.startsWith('view=') && views.has(decodeURIComponent(hash.slice(5)))) { openView(decodeURIComponent(hash.slice(5))); return true; }
    if (hash.startsWith('tab=') && slots.has(hash.slice(4))) { openSlot(hash.slice(4), { resetTrail: true }); return true; }
    return false;
  }
  if (!fromHash()) {
    const first = data.slots.find((slot) => slot.id === 'containers' && viewsBySlot.get(slot.id).length)
      || data.slots.find((slot) => viewsBySlot.get(slot.id).length);
    openSlot(first.id, { resetTrail: true });
  }
  root.dataset.ready = 'true';
})();`;

export function renderWorkspaceShell({ title, subtitle, system, workspacePath, slots, views, pending }) {
  const payload = { title, system, workspacePath, slots, views, pending };
  return `<!DOCTYPE html>
<html lang="en" data-theme="light" data-blueprint-lens-artifact="c4-workspace">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Blueprint Lens C4 workspace">
<title>${escapeHtml(title)}</title>
<script>(function(){try{var t=localStorage.getItem('blueprint-lens-theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;}catch(_){}})();</script>
<style>${STYLE}</style>
</head>
<body>
<header class="ws-header">
  ${MARK}
  <div class="ws-heading">
    <div class="ws-kicker">C4 workspace · ${escapeHtml(system)}</div>
    <h1 class="ws-title">${escapeHtml(title)}</h1>
    ${subtitle ? `<p class="ws-subtitle">${escapeHtml(subtitle)}</p>` : ''}
  </div>
  <button class="ws-theme" id="ws-theme" type="button">Dark theme</button>
</header>
<div class="ws-tabs" id="ws-tabs" role="tablist" aria-label="C4 levels and views"></div>
<div class="ws-bar" id="ws-bar"></div>
<main class="ws-stage" id="ws-stage" role="tabpanel" aria-live="polite"></main>
<p class="ws-sr" id="ws-status" role="status"></p>
<footer class="ws-footer">Made with Blueprint Lens. Each tab is a verified Blueprint Lens diagram; click a highlighted box, or a “Zoom in” button, to open the next level.</footer>
<script type="application/json" id="blueprint-lens-c4-data">${scriptJson(payload)}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
