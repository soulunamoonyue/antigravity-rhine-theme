'use strict';

/**
 * agy-rhine-theme — Electron Main Process Hook for Antigravity Desktop
 *
 * Loaded via a single guarded line prepended to dist/main.js inside app.asar:
 *   try{require("<path-to-repo>/src/main-hook.js")}catch(e){console.error("[agy-rhine]",e)}
 *
 * Design principles:
 *  - Zero external npm dependencies
 *  - Never throws into Antigravity's main process (100% defensive try/catch)
 *  - Never touches updater, auth, language server, or preload.js
 *  - Gracefully degrades if Antigravity internal module names change in updates
 *  - Runs Rhine 4.5s boot splash in an isolated transparent WebContentsView so
 *    Hub cold-start bundle/React hydration never stutters the splash animation.
 */

if (global.__AGY_RHINE_HOOKED__) {
  return;
}
global.__AGY_RHINE_HOOKED__ = true;

const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const STATE_PATH = path.join(ROOT_DIR, 'state.json');

const SPLASH_SCHEME = 'rhine-splash';
const SPLASH_PARTITION = 'agy-rhine-splash';

const { normalizeConfig, resolveAccentColors } = require('./defaults');

/* ── Register isolated scheme before app.whenReady() ─────────────────────── */
let schemePrivilegedRegistered = false;
try {
  const electron = require('electron');
  if (electron && electron.protocol && typeof electron.protocol.registerSchemesAsPrivileged === 'function') {
    electron.protocol.registerSchemesAsPrivileged([
      {
        scheme: SPLASH_SCHEME,
        privileges: {
          standard: true,
          secure: true,
          supportFetchAPI: true,
          bypassCSP: true,
        },
      },
    ]);
    schemePrivilegedRegistered = true;
  }
} catch (err) {
  console.warn('[agy-rhine] Scheme registration skipped:', err.message);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.warn('[agy-rhine] Failed to read ' + path.basename(filePath) + ':', err.message);
  }
  return fallback;
}

function writeJsonAtomic(filePath, obj) {
  try {
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, filePath);
  } catch (err) {
    console.warn('[agy-rhine] Failed to write ' + path.basename(filePath) + ':', err.message);
  }
}

function loadConfig() {
  return normalizeConfig(readJsonSafe(CONFIG_PATH, {}));
}

function localDayString() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function loadState() {
  return readJsonSafe(STATE_PATH, {});
}

function markPlayedToday() {
  const st = loadState();
  st.lastPlayedDay = localDayString();
  writeJsonAtomic(STATE_PATH, st);
}

let splashPlayedThisLaunch = false;

function shouldPlaySplashNow(cfg) {
  if (!cfg.splashEnabled) return false;
  if (cfg.splashWhen === 'always') return true;
  if (cfg.splashWhen === 'daily') {
    const st = loadState();
    if (st.lastPlayedDay === localDayString()) return false;
    return !splashPlayedThisLaunch;
  }
  // 'launch': play once per cold Antigravity process launch
  return !splashPlayedThisLaunch;
}

/* ── On-demand Asset & Source Caches (avoid bloated Hub bootPayload) ─────── */
const IMAGE_FILES = Object.freeze({
  barsLight: 'bars-light.jpg',
  barsDark: 'bars-dark.jpg',
  specimen: 'specimen.jpg',
});

let cachedAudio = null;
function loadAudioAssets() {
  if (cachedAudio) return cachedAudio;
  const audio = {};
  const audioDir = path.join(ROOT_DIR, 'assets', 'audio');
  try {
    if (fs.existsSync(audioDir)) {
      for (const file of fs.readdirSync(audioDir)) {
        if (file.endsWith('.mp3')) {
          const name = file.slice(0, -4);
          audio[name] = fs.readFileSync(path.join(audioDir, file)).toString('base64');
        }
      }
    }
  } catch (err) {
    console.warn('[agy-rhine] Audio preload skipped:', err.message);
  }
  cachedAudio = audio;
  return cachedAudio;
}

const rawImageCache = new Map();
function loadRawImageBuffer(filename) {
  if (rawImageCache.has(filename)) return rawImageCache.get(filename);
  try {
    const p = path.join(ROOT_DIR, 'assets', 'images', filename);
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      rawImageCache.set(filename, buf);
      return buf;
    }
  } catch (err) {
    console.warn('[agy-rhine] Image read skipped (' + filename + '):', err.message);
  }
  return null;
}

const imageDataUrlCache = {};
function loadImageDataUrls(keys) {
  const out = {};
  for (const key of keys) {
    const file = IMAGE_FILES[key];
    if (!file) continue;
    if (imageDataUrlCache[key]) {
      out[key] = imageDataUrlCache[key];
      continue;
    }
    const buf = loadRawImageBuffer(file);
    if (buf) {
      imageDataUrlCache[key] = 'data:image/jpeg;base64,' + buf.toString('base64');
      out[key] = imageDataUrlCache[key];
    }
  }
  return out;
}

const srcFileCache = new Map();
function readSrcFile(name, allowCached = false) {
  const full = path.join(__dirname, name);
  if (allowCached && srcFileCache.has(name)) {
    return srcFileCache.get(name).content;
  }
  try {
    const stat = fs.statSync(full);
    const cached = srcFileCache.get(name);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.content;
    }
    const content = fs.readFileSync(full, 'utf8');
    srcFileCache.set(name, { mtimeMs: stat.mtimeMs, content });
    return content;
  } catch (_) {
    return fs.readFileSync(full, 'utf8');
  }
}

function prewarmStartupFiles() {
  const files = [
    'defaults.js',
    'theme.css',
    'resume-fx.css',
    'renderer.js',
    'splash-rhine.css',
    'splash-rhine.js',
  ];
  for (const name of files) {
    try { readSrcFile(name, false); } catch (_) {}
  }
}

function safeInlineStyle(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

function safeInlineScript(js) {
  return js.replace(/<\/script/gi, '<\\/script');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function resolveAppVersion(electron) {
  try {
    return electron.app.getVersion() || '2.35';
  } catch (_) {
    return '2.35';
  }
}

/* ── Window & WebContents Helpers ────────────────────────────────────────── */
function resolveHubContents(electron, win) {
  if (!win || win.isDestroyed?.()) return null;
  if (win.webContents && !win.webContents.isDestroyed?.()) {
    return win.webContents;
  }
  try {
    const children = win.contentView?.children || [];
    for (const child of children) {
      const wc = child && child.webContents;
      if (!wc || wc.isDestroyed?.()) continue;
      if (!electron.session || wc.session === electron.session.defaultSession) {
        return wc;
      }
    }
  } catch (_) {}
  return null;
}

function findOwnerWindowForContents(electron, contents) {
  try {
    const wins = [
      ...(typeof electron.BaseWindow?.getAllWindows === 'function' ? electron.BaseWindow.getAllWindows() : []),
      ...(typeof electron.BrowserWindow?.getAllWindows === 'function' ? electron.BrowserWindow.getAllWindows() : []),
    ];
    return wins.find((w) => {
      if (!w || w.isDestroyed?.()) return false;
      if (w.webContents === contents) return true;
      const children = w.contentView?.children || [];
      return children.some((v) => v && v.webContents === contents);
    }) || null;
  } catch (_) {
    return null;
  }
}

const STARTUP_MEDIA_GATE_SCRIPT = `(function () {
  if (window.__AGY_RHINE_MEDIA_GATE_INSTALLED__) return;
  var md = navigator && navigator.mediaDevices;
  if (!md || typeof md.enumerateDevices !== 'function') return;
  window.__AGY_RHINE_MEDIA_GATE_INSTALLED__ = true;
  window.__AGY_RHINE_DEFER_MEDIA__ = true;
  var origEnum = md.enumerateDevices.bind(md);
  var origGum = typeof md.getUserMedia === 'function' ? md.getUserMedia.bind(md) : null;
  var origAdd = typeof md.addEventListener === 'function' ? md.addEventListener.bind(md) : null;
  var origRemove = typeof md.removeEventListener === 'function' ? md.removeEventListener.bind(md) : null;
  var waiters = [];
  var pendingListeners = [];
  var hasPendingOnDeviceChange = false;
  var pendingOnDeviceChange = null;
  var safetyTimer = null;
  function defineOwn(prop, desc) {
    try { Object.defineProperty(md, prop, desc); return true; } catch (_) { return false; }
  }
  function flush() {
    if (!window.__AGY_RHINE_DEFER_MEDIA__) return;
    window.__AGY_RHINE_DEFER_MEDIA__ = false;
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    try { delete md.enumerateDevices; } catch (_) { try { md.enumerateDevices = origEnum; } catch (_) {} }
    if (origGum) { try { delete md.getUserMedia; } catch (_) { try { md.getUserMedia = origGum; } catch (_) {} } }
    if (origAdd) { try { delete md.addEventListener; } catch (_) {} }
    if (origRemove) { try { delete md.removeEventListener; } catch (_) {} }
    try { delete md.ondevicechange; } catch (_) {}
    if (hasPendingOnDeviceChange) {
      var h = pendingOnDeviceChange;
      hasPendingOnDeviceChange = false;
      pendingOnDeviceChange = null;
      try { md.ondevicechange = h; } catch (_) {}
    }
    if (origAdd && pendingListeners.length) {
      var ls = pendingListeners.splice(0, pendingListeners.length);
      for (var i = 0; i < ls.length; i++) {
        try { origAdd('devicechange', ls[i].fn, ls[i].opts); } catch (_) {}
      }
    }
    var list = waiters.splice(0, waiters.length);
    if (!list.length) return;
    var shared;
    try { shared = origEnum(); } catch (e) { shared = Promise.reject(e); }
    for (var j = 0; j < list.length; j++) {
      Promise.resolve(shared).then(list[j].resolve, list[j].reject);
    }
  }
  window.__AGY_RHINE_RELEASE_MEDIA__ = flush;
  safetyTimer = setTimeout(flush, 16000);
  var ok = defineOwn('enumerateDevices', {
    configurable: true,
    writable: true,
    value: function () {
      if (!window.__AGY_RHINE_DEFER_MEDIA__) return origEnum();
      return new Promise(function (resolve, reject) {
        waiters.push({ resolve: resolve, reject: reject });
      });
    },
  });
  if (!ok) { flush(); return; }
  if (origGum) {
    defineOwn('getUserMedia', {
      configurable: true,
      writable: true,
      value: function () {
        flush();
        return origGum.apply(md, arguments);
      },
    });
  }
  if (origAdd) {
    defineOwn('addEventListener', {
      configurable: true,
      writable: true,
      value: function (type, fn, opts) {
        if (window.__AGY_RHINE_DEFER_MEDIA__ && type === 'devicechange' && fn) {
          pendingListeners.push({ fn: fn, opts: opts });
          return;
        }
        return origAdd.apply(md, arguments);
      },
    });
  }
  if (origRemove) {
    defineOwn('removeEventListener', {
      configurable: true,
      writable: true,
      value: function (type, fn, opts) {
        if (type === 'devicechange' && pendingListeners.length) {
          pendingListeners = pendingListeners.filter(function (x) { return x.fn !== fn; });
        }
        return origRemove.apply(md, arguments);
      },
    });
  }
  defineOwn('ondevicechange', {
    configurable: true,
    get: function () { return pendingOnDeviceChange; },
    set: function (v) {
      hasPendingOnDeviceChange = true;
      pendingOnDeviceChange = v;
    },
  });
})();`;

const STARTUP_PLUGIN_IFRAME_GATE_SCRIPT = `(function () {
  if (window.__AGY_RHINE_PLUGIN_IFRAME_GATE_INSTALLED__) return;
  var proto = typeof HTMLIFrameElement === 'function' ? HTMLIFrameElement.prototype : null;
  if (!proto) return;
  var origSrcDesc = Object.getOwnPropertyDescriptor(proto, 'src');
  if (!origSrcDesc || !origSrcDesc.configurable || typeof origSrcDesc.set !== 'function' || typeof origSrcDesc.get !== 'function') return;
  var origSetAttr = Element.prototype.setAttribute;
  var origGetAttr = Element.prototype.getAttribute;
  var origRemoveAttr = Element.prototype.removeAttribute;
  if (typeof origSetAttr !== 'function' || typeof origGetAttr !== 'function') return;

  window.__AGY_RHINE_PLUGIN_IFRAME_GATE_INSTALLED__ = true;
  window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__ = true;

  var deferred = new Map();
  var safetyTimer = null;

  function isDeferredUrl(val) {
    if (typeof val !== 'string' || !val) return false;
    var s = val.trim();
    if (/^plugin:\\/\\//i.test(s)) return true;
    if (/^https?:\\/\\/(127\\.0\\.0\\.1|localhost)(:\\d+)?(\\/|$)/i.test(s)) {
      try {
        var u = new URL(s);
        if (window.location && u.origin !== window.location.origin) return true;
      } catch (_) {}
    }
    return false;
  }

  function flush() {
    if (!window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__) return;
    window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__ = false;
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    try { Object.defineProperty(proto, 'src', origSrcDesc); } catch (_) {}
    try { delete proto.setAttribute; } catch (_) {}
    try { delete proto.getAttribute; } catch (_) {}
    try { delete proto.removeAttribute; } catch (_) {}

    var entries = [];
    deferred.forEach(function (item, el) {
      if (el && el.isConnected !== false) entries.push({ el: el, item: item });
    });
    deferred.clear();

    var step = 0;
    for (var i = 0; i < entries.length; i++) {
      (function (entry, delayMs) {
        var apply = function () {
          try {
            if (!entry.el || entry.el.isConnected === false) return;
            if (entry.item.viaAttr) {
              origSetAttr.call(entry.el, 'src', entry.item.url);
            } else {
              origSrcDesc.set.call(entry.el, entry.item.url);
            }
          } catch (_) {}
        };
        if (delayMs <= 0) apply();
        else setTimeout(apply, delayMs);
      })(entries[i], step * 260);
      step += 1;
    }
  }

  window.__AGY_RHINE_RELEASE_PLUGIN_IFRAMES__ = flush;
  safetyTimer = setTimeout(flush, 16000);

  try {
    Object.defineProperty(proto, 'src', {
      configurable: true,
      enumerable: origSrcDesc.enumerable,
      get: function () {
        if (window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__ && deferred.has(this)) {
          return deferred.get(this).url;
        }
        return origSrcDesc.get.call(this);
      },
      set: function (val) {
        if (window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__) {
          if (isDeferredUrl(val)) {
            deferred.set(this, { url: String(val), viaAttr: false });
            return;
          }
          deferred.delete(this);
        }
        origSrcDesc.set.call(this, val);
      },
    });
    proto.setAttribute = function (name, value) {
      if (window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__ && typeof name === 'string' && name.toLowerCase() === 'src') {
        if (isDeferredUrl(value)) {
          deferred.set(this, { url: String(value), viaAttr: true });
          return;
        }
        deferred.delete(this);
      }
      return origSetAttr.apply(this, arguments);
    };
    proto.getAttribute = function (name) {
      if (window.__AGY_RHINE_DEFER_PLUGIN_IFRAMES__ && typeof name === 'string' && name.toLowerCase() === 'src' && deferred.has(this)) {
        return deferred.get(this).url;
      }
      return origGetAttr.apply(this, arguments);
    };
    if (typeof origRemoveAttr === 'function') {
      proto.removeAttribute = function (name) {
        if (typeof name === 'string' && name.toLowerCase() === 'src') {
          deferred.delete(this);
        }
        return origRemoveAttr.apply(this, arguments);
      };
    }
  } catch (_) {
    flush();
  }
})();`;

const STARTUP_HUB_SETTLE_PROBE_SCRIPT = `(function () {
  if (window.__AGY_RHINE_HUB_SETTLE_PROBE_STARTED__) return;
  window.__AGY_RHINE_HUB_SETTLE_PROBE_STARTED__ = true;
  var done = false;
  var startTs = performance.now();
  var mountedAt = 0;
  var calmSince = 0;
  var smoothFrames = 0;
  var prevTs = startTs;
  var safetyTimer = null;
  var rafId = 0;

  function finish() {
    if (done) return;
    done = true;
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    if (rafId) { try { cancelAnimationFrame(rafId); } catch (_) {} rafId = 0; }
    try { console.debug('__AGY_RHINE_HUB_SETTLED__'); } catch (_) {}
  }

  function isHubUiMounted() {
    var body = document.body;
    if (!body) return false;
    if (body.querySelector('textarea, [contenteditable="true"]')) return true;
    var interactive = body.querySelectorAll('button, a, [role="button"], input');
    return Boolean(interactive && interactive.length >= 8);
  }

  // Hard cap: never delay splash start more than 2.55s after Hub dom-ready
  safetyTimer = setTimeout(finish, 2550);

  function step(ts) {
    if (done) return;
    var dt = ts - prevTs;
    prevTs = ts;
    var elapsed = ts - startTs;

    if (!mountedAt) {
      if (elapsed >= 650 && (isHubUiMounted() || elapsed >= 1700)) {
        mountedAt = ts;
        calmSince = 0;
        smoothFrames = 0;
      }
      rafId = requestAnimationFrame(step);
      return;
    }

    // Require BOTH cold-start Hub React/i18n/GPU first-paint bursts to finish:
    // >= 1800ms after dom-ready (past Peak #1 onset ~1720ms) AND 240ms continuous
    // smooth frames (<= 22ms, wider than the ~196ms max gap between Peak #1 & Peak #2).
    if (dt > 0 && dt <= 22) {
      if (!calmSince) calmSince = ts;
      smoothFrames += 1;
    } else if (dt > 22) {
      calmSince = 0;
      smoothFrames = 0;
    }

    if (elapsed >= 1800 && calmSince > 0 && (ts - calmSince) >= 240 && smoothFrames >= 8) {
      finish();
      return;
    }
    if (elapsed >= 2500) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(step);
  }
  rafId = requestAnimationFrame(step);
})();`;

function extractConsoleMessage(args) {
  const first = args[0];
  if (first && typeof first === 'object' && typeof first.message === 'string') {
    return first.message;
  }
  return typeof args[2] === 'string' ? args[2] : '';
}

/* ── Isolated Rhine Splash Protocol & WebContentsView Engine ─────────────── */
let splashProtocolState = 'uninit'; // 'uninit' | 'ready' | 'failed'
let nextOverlaySessionId = 1;
const overlaySessions = new Map();
const activeOverlayByWin = new WeakMap();
const activeOverlayByContents = new WeakMap();

function buildRhineOverlayHtml(sessionData) {
  const dark = Boolean(sessionData.dark);
  const bg = dark ? '#151517' : '#edece8';
  const ink = dark ? '#ecebe7' : '#141414';
  const accent = (sessionData.runtimeCfg && sessionData.runtimeCfg.resolvedAccent) || (dark ? '#f0893e' : '#e46f24');
  const dot = dark ? 'rgba(236,235,231,0.06)' : 'rgba(20,20,20,0.09)';
  const vignette = dark ? 'rgba(0,0,0,0.35)' : 'rgba(20,20,20,0.045)';
  const initialRounded = Boolean(sessionData.initialRounded);
  const waitForHostStart = Boolean(sessionData.waitForHubPeak);
  const origin = SPLASH_SCHEME + '://app';
  const runtimeBoot = {
    config: sessionData.runtimeCfg,
    assets: {
      images: {
        barsLight: origin + '/assets/images/bars-light.jpg',
        barsDark: origin + '/assets/images/bars-dark.jpg',
        specimen: origin + '/assets/images/specimen.jpg',
      },
    },
    isStartup: Boolean(sessionData.isStartup),
    waitForHostReady: Boolean(sessionData.waitForHub),
    waitForHostStart: waitForHostStart,
    maxHostStartWaitMs: 3100,
    maxHostWaitMs: 2500,
  };
  const inlineCss = safeInlineStyle(readSrcFile('splash-rhine.css', Boolean(sessionData.isStartup)));
  const inlineJs = safeInlineScript(readSrcFile('splash-rhine.js', Boolean(sessionData.isStartup)));
  const windowModeCss = `
  html.rl-win-rounded #rhine-splash,
  html.rl-win-rounded #rhine-boot-cover {
    border-radius: 8px;
    overflow: hidden;
  }
  #rhine-splash .rl-drag,
  #rhine-boot-cover {
    -webkit-app-region: no-drag !important;
  }`;

  return `<!doctype html>
<html class="${initialRounded ? 'rl-win-rounded' : ''}">
<head>
<meta charset="utf-8">
<style>${inlineCss}</style>
<style>
  html, body {
    margin: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
  }
  #rhine-boot-cover {
    position: fixed;
    inset: 0;
    z-index: 1;
    background-color: ${bg};
    background-image:
      radial-gradient(ellipse at 50% 46%, transparent 52%, ${vignette} 100%),
      radial-gradient(${dot} 1px, transparent 1.3px);
    background-size: 100% 100%, 22px 22px;
    background-position: 0 0, 11px 11px;
    -webkit-app-region: drag;
  }
  #rhine-boot-wait {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    pointer-events: none;
    user-select: none;
    color: ${ink};
    font: 500 10px/1 "Cascadia Mono", Consolas, Menlo, monospace;
    letter-spacing: 0.26em;
    opacity: 0.56;
  }
  #rhine-boot-wait i {
    display: inline-block;
    width: 6px;
    height: 6px;
    background: ${accent};
  }${windowModeCss}
</style>
</head>
<body>
<div id="rhine-boot-cover"></div>
<script>window.__AGY_RHINE_OVERLAY_BOOT__ = ${safeJsonForScript(runtimeBoot)};</script>
<script>${inlineJs}</script>
<script>
(function () {
  var boot = window.__AGY_RHINE_OVERLAY_BOOT__;
  var launcher = window.__AGY_SPLASH_RHINE__;
  if (!boot || !launcher || typeof launcher.mount !== 'function') {
    console.debug('__AGY_OVERLAY_DONE__');
    return;
  }
  var hostAlreadyReady = false;
  var hostAlreadySettled = false;
  function clearBootHold() {
    var cover = document.getElementById('rhine-boot-cover');
    if (cover) cover.remove();
    var waitEl = document.getElementById('rhine-boot-wait');
    if (waitEl) waitEl.remove();
  }
  var handle = launcher.mount(boot.config, boot.assets, {
    deferUntilSmooth: false,
    startupStabilize: Boolean(boot.isStartup),
    startupMinWarmupMs: 140,
    startupStabilizeMaxMs: 750,
    waitForHostStart: Boolean(boot.waitForHostStart),
    maxHostStartWaitMs: boot.maxHostStartWaitMs,
    postHostMinWarmupMs: 0,
    postHostStabilizeMaxMs: 120,
    waitForHostReady: Boolean(boot.waitForHostReady),
    maxHostWaitMs: boot.maxHostWaitMs,
    onStart: function () {
      clearBootHold();
      console.debug('__AGY_OVERLAY_STARTED__');
    },
    onBeforeLeave: function () {
      clearBootHold();
      console.debug('__AGY_OVERLAY_TRANSPARENT__');
    },
    onDone: function () {
      console.debug('__AGY_OVERLAY_DONE__');
    },
  });
  // Remove static cover right after #rhine-splash (.rl-door) is in DOM
  var cover = document.getElementById('rhine-boot-cover');
  if (cover && document.getElementById('rhine-splash')) cover.remove();
  // Show a crisp, completely static terminal sync label while waiting for Hub's
  // cold-start GPU/React peak to finish before launching the 4.5s timeline.
  if (boot.waitForHostStart && !hostAlreadySettled) {
    var waitEl = document.createElement('div');
    waitEl.id = 'rhine-boot-wait';
    waitEl.innerHTML = '<i></i><span>SYNCHRONIZING TERMINAL</span>';
    document.body.appendChild(waitEl);
  }

  window.__AGY_OVERLAY_SET_ROUNDED__ = function (on) {
    document.documentElement.classList.toggle('rl-win-rounded', Boolean(on));
  };
  window.__AGY_OVERLAY_HUB_READY__ = function () {
    hostAlreadyReady = true;
    if (handle && typeof handle.setHostReady === 'function') {
      handle.setHostReady();
    }
  };
  window.__AGY_OVERLAY_HUB_SETTLED__ = function () {
    hostAlreadySettled = true;
    if (handle && typeof handle.setHostStartReady === 'function') {
      handle.setHostStartReady();
    }
  };
  if (hostAlreadyReady && handle && typeof handle.setHostReady === 'function') {
    handle.setHostReady();
  }
  if (hostAlreadySettled && handle && typeof handle.setHostStartReady === 'function') {
    handle.setHostStartReady();
  }
})();
</script>
</body>
</html>`;
}

function ensureSplashProtocol(electron) {
  if (splashProtocolState === 'ready') return true;
  if (splashProtocolState === 'failed') return false;
  try {
    if (!schemePrivilegedRegistered) {
      splashProtocolState = 'failed';
      return false;
    }
    if (!electron || !electron.session || typeof electron.session.fromPartition !== 'function') {
      splashProtocolState = 'failed';
      return false;
    }
    if (typeof Response !== 'function') {
      splashProtocolState = 'failed';
      return false;
    }
    const ses = electron.session.fromPartition(SPLASH_PARTITION);
    if (!ses || !ses.protocol || typeof ses.protocol.handle !== 'function') {
      splashProtocolState = 'failed';
      return false;
    }

    ses.protocol.handle(SPLASH_SCHEME, (request) => {
      try {
        const u = new URL(request.url);
        const p = u.pathname;
        if (p === '/' || p === '/index.html') {
          const id = u.searchParams.get('id') || '';
          const sessionData = overlaySessions.get(id);
          if (!sessionData) {
            return new Response('<!doctype html><html><body style="margin:0;background:transparent"></body></html>', {
              status: 200,
              headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
            });
          }
          return new Response(buildRhineOverlayHtml(sessionData), {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
          });
        }
        if (p === '/splash-rhine.css') {
          return new Response(readSrcFile('splash-rhine.css'), {
            status: 200,
            headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' },
          });
        }
        if (p === '/splash-rhine.js') {
          return new Response(readSrcFile('splash-rhine.js'), {
            status: 200,
            headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' },
          });
        }
        if (p === '/assets/images/bars-light.jpg' || p === '/assets/images/bars-dark.jpg' || p === '/assets/images/specimen.jpg') {
          const file = path.basename(p);
          const buf = loadRawImageBuffer(file);
          if (buf) {
            return new Response(buf, {
              status: 200,
              headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600' },
            });
          }
        }
        return new Response('Not Found', { status: 404 });
      } catch (err) {
        console.warn('[agy-rhine] Splash protocol error:', err.message);
        return new Response('Error', { status: 500 });
      }
    });

    splashProtocolState = 'ready';
    return true;
  } catch (err) {
    console.warn('[agy-rhine] Failed to initialize splash protocol:', err.message);
    splashProtocolState = 'failed';
    return false;
  }
}

function resolveOverlayTargetBounds(electron, win) {
  if (!win || win.isDestroyed?.()) return null;
  let b = null;
  try { b = typeof win.getContentBounds === 'function' ? win.getContentBounds() : null; } catch (_) {}
  if (!b || !(b.width > 0 && b.height > 0)) {
    try { b = typeof win.getBounds === 'function' ? win.getBounds() : null; } catch (_) {}
  }
  if (!b || !(b.width > 0 && b.height > 0)) return null;
  let rect = {
    x: Math.round(b.x),
    y: Math.round(b.y),
    width: Math.round(b.width),
    height: Math.round(b.height),
  };
  // On Windows, maximized titleBarStyle:'hidden' windows overhang by ~8px per edge;
  // clamp to display workArea so the child overlay never spills onto adjacent monitors.
  if (process.platform === 'win32' && win.isMaximized?.() && !win.isFullScreen?.()) {
    try {
      const disp = electron.screen?.getDisplayMatching?.(rect);
      const wa = disp && disp.workArea;
      if (wa && wa.width > 0 && wa.height > 0) {
        const left = Math.max(rect.x, Math.round(wa.x));
        const top = Math.max(rect.y, Math.round(wa.y));
        const right = Math.min(rect.x + rect.width, Math.round(wa.x + wa.width));
        const bottom = Math.min(rect.y + rect.height, Math.round(wa.y + wa.height));
        if (right > left && bottom > top) {
          rect = { x: left, y: top, width: right - left, height: bottom - top };
        }
      }
    } catch (_) {}
  }
  return rect;
}

function launchRhineWindowOverlay(electron, win, opts) {
  if (!win || win.isDestroyed?.()) return null;
  if (typeof electron.BrowserWindow !== 'function' || !ensureSplashProtocol(electron)) return null;

  const initBounds = resolveOverlayTargetBounds(electron, win);
  if (!initBounds) return null;

  const cfg = opts.cfg || loadConfig();
  const dark = Boolean(opts.dark);
  const acc = resolveAccentColors(cfg);
  const accent = dark ? acc.dark : acc.light;
  const solidBg = dark ? '#151517' : '#edece8';
  const duration = Math.min(15000, Math.max(1500, Number(cfg.rhineDuration) || 4500));
  const waitForHub = Boolean(opts.waitForHub);
  const isStartup = Boolean(opts.isStartup);
  const waitForHubPeak = Boolean(isStartup && waitForHub);
  const hubContents = opts.hubContents || resolveHubContents(electron, win);
  const isRounded = () => process.platform === 'win32' && !win.isDestroyed?.() && !win.isMaximized?.() && !win.isFullScreen?.();

  const sessionId = String(nextOverlaySessionId++);
  loadRawImageBuffer(dark ? 'bars-dark.jpg' : 'bars-light.jpg');
  loadRawImageBuffer('specimen.jpg');

  overlaySessions.set(sessionId, {
    dark,
    isStartup,
    waitForHub,
    waitForHubPeak,
    initialRounded: isRounded(),
    runtimeCfg: Object.assign({}, cfg, {
      appVersion: resolveAppVersion(electron),
      resolvedDark: dark,
      resolvedAccent: accent,
    }),
  });

  // Zero-process native Aura cover inside parent window while child BrowserWindow
  // renders its very first frame (~100ms), removed cleanly before timeline starts.
  let coverView = null;
  let coverRemoveTimer = null;
  const removeCoverView = () => {
    if (coverRemoveTimer) { clearTimeout(coverRemoveTimer); coverRemoveTimer = null; }
    if (!coverView) return;
    const cv = coverView;
    coverView = null;
    try { if (!win.isDestroyed?.()) win.contentView?.removeChildView?.(cv); } catch (_) {}
  };
  if (typeof electron.View === 'function' && win.contentView) {
    try {
      coverView = new electron.View();
      coverView.setBackgroundColor?.(solidBg);
      const [cw, ch] = win.getContentSize?.() || [initBounds.width, initBounds.height];
      if (cw > 0 && ch > 0) coverView.setBounds?.({ x: 0, y: 0, width: cw, height: ch });
      win.contentView.addChildView(coverView);
    } catch (_) {
      coverView = null;
    }
  }

  let splashWin;
  try {
    splashWin = new electron.BrowserWindow({
      x: initBounds.x,
      y: initBounds.y,
      width: initBounds.width,
      height: initBounds.height,
      useContentSize: true,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      thickFrame: false,
      parent: win,
      modal: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      show: false,
      focusable: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
        transparent: true,
        partition: SPLASH_PARTITION,
      },
    });
  } catch (err) {
    removeCoverView();
    overlaySessions.delete(sessionId);
    console.warn('[agy-rhine] Child BrowserWindow overlay unavailable:', err.message);
    return null;
  }

  const splashContents = splashWin.webContents;
  splashContents.setWindowOpenHandler?.(() => ({ action: 'deny' }));
  const onWillNavigate = (event, legacyUrl) => {
    const targetUrl = (event && typeof event.url === 'string') ? event.url : legacyUrl;
    if (typeof targetUrl !== 'string' || !targetUrl.startsWith(SPLASH_SCHEME + '://')) {
      event.preventDefault();
    }
  };
  splashContents.on?.('will-navigate', onWillNavigate);

  // Hide native Windows titleBarOverlay while splash covers the window
  try {
    if (typeof win.setTitleBarOverlay === 'function') {
      win.setTitleBarOverlay({ color: '#00000000', symbolColor: '#00000000' });
    }
  } catch (_) {}

  let hubReady = !waitForHub;
  let hubSettled = !waitForHubPeak;
  let viewLoaded = false;
  let shown = false;
  let waitingForWinShow = false;
  let transparentSet = false;
  let hardTimer = null;
  let showFallbackTimer = null;
  let lastRounded = isRounded();

  const syncBounds = () => {
    if (controller.cleaned || win.isDestroyed?.() || splashWin.isDestroyed?.()) return;
    const rect = resolveOverlayTargetBounds(electron, win);
    if (!rect) return;
    try { splashWin.setBounds?.(rect, false); } catch (_) {
      try { splashWin.setBounds?.(rect); } catch (_) {}
    }
    if (coverView && !win.isDestroyed?.()) {
      try {
        const [cw, ch] = win.getContentSize?.() || [rect.width, rect.height];
        if (cw > 0 && ch > 0) coverView.setBounds?.({ x: 0, y: 0, width: cw, height: ch });
      } catch (_) {}
    }
    const roundedNow = isRounded();
    if (roundedNow !== lastRounded) {
      lastRounded = roundedNow;
      if (!splashContents.isDestroyed?.()) {
        void splashContents.executeJavaScript(
          'window.__AGY_OVERLAY_SET_ROUNDED__?.(' + (roundedNow ? 'true' : 'false') + ')',
          true
        ).catch(() => {});
      }
    }
  };

  const onWinHidden = () => controller.cleanup(true);
  const onWinClosed = () => controller.cleanup(false);
  const onWinShow = () => {
    waitingForWinShow = false;
    showSplashWindow();
  };

  const showSplashWindow = () => {
    if (shown || controller.cleaned || win.isDestroyed?.() || splashWin.isDestroyed?.()) return;
    if (showFallbackTimer) { clearTimeout(showFallbackTimer); showFallbackTimer = null; }
    if (win.isMinimized?.()) {
      controller.cleanup(true);
      return;
    }
    if (typeof win.isVisible === 'function' && !win.isVisible()) {
      if (!waitingForWinShow) {
        waitingForWinShow = true;
        win.once?.('show', onWinShow);
      }
      return;
    }
    shown = true;
    syncBounds();
    try {
      const winFocused = typeof win.isFocused === 'function' ? win.isFocused() : true;
      if (winFocused) {
        splashWin.show?.();
      } else if (typeof splashWin.showInactive === 'function') {
        splashWin.showInactive();
      } else {
        splashWin.show?.();
      }
    } catch (_) {}
    // Re-apply bounds once right after first ShowWindow (fixes 125% DPI rect drift)
    syncBounds();
    if (coverView && !coverRemoveTimer) {
      coverRemoveTimer = setTimeout(removeCoverView, 60);
    }
  };

  const controller = {
    cleaned: false,
    isStartup,
    window: splashWin,
    markHubReady() {
      if (hubReady || controller.cleaned) return;
      hubReady = true;
      if (viewLoaded && !splashContents.isDestroyed?.()) {
        void splashContents.executeJavaScript('window.__AGY_OVERLAY_HUB_READY__?.()', true).catch(() => {});
      }
    },
    markHubSettled() {
      if (hubSettled || controller.cleaned) return;
      hubSettled = true;
      if (viewLoaded && !splashContents.isDestroyed?.()) {
        void splashContents.executeJavaScript('window.__AGY_OVERLAY_HUB_SETTLED__?.()', true).catch(() => {});
      }
    },
    cleanup(notifyHub = true) {
      if (controller.cleaned) return;
      controller.cleaned = true;
      if (hardTimer) { clearTimeout(hardTimer); hardTimer = null; }
      if (showFallbackTimer) { clearTimeout(showFallbackTimer); showFallbackTimer = null; }
      removeCoverView();
      overlaySessions.delete(sessionId);
      if (activeOverlayByWin.get(win) === controller) activeOverlayByWin.delete(win);
      if (hubContents && activeOverlayByContents.get(hubContents) === controller) {
        activeOverlayByContents.delete(hubContents);
      }
      try { splashContents?.off?.('will-navigate', onWillNavigate); } catch (_) {}
      try {
        if (!win.isDestroyed?.()) {
          win.off?.('move', syncBounds);
          win.off?.('moved', syncBounds);
          win.off?.('resize', syncBounds);
          win.off?.('maximize', syncBounds);
          win.off?.('unmaximize', syncBounds);
          win.off?.('enter-full-screen', syncBounds);
          win.off?.('leave-full-screen', syncBounds);
          win.off?.('minimize', onWinHidden);
          win.off?.('hide', onWinHidden);
          win.off?.('closed', onWinClosed);
          if (waitingForWinShow) win.off?.('show', onWinShow);
        }
      } catch (_) {}

      let shouldRestoreFocus = false;
      try {
        shouldRestoreFocus = Boolean(
          notifyHub &&
          !win.isDestroyed?.() &&
          ((!splashWin.isDestroyed?.() && splashWin.isFocused?.()) || win.isFocused?.())
        );
      } catch (_) {}

      // Transfer focus back to parent win BEFORE destroying child splashWin so
      // Windows never flashes a background window underneath Antigravity.
      if (shouldRestoreFocus) {
        try { win.focus?.(); } catch (_) {}
      }
      try { if (!splashWin.isDestroyed?.()) splashWin.hide?.(); } catch (_) {}
      try {
        if (!splashWin.isDestroyed?.()) {
          if (typeof splashWin.destroy === 'function') splashWin.destroy();
          else splashWin.close?.();
        }
      } catch (_) {}

      if (notifyHub && hubContents && !hubContents.isDestroyed?.()) {
        if (shouldRestoreFocus) {
          try { hubContents.focus?.(); } catch (_) {}
        }
        void hubContents.executeJavaScript('window.__AGY_RHINE_API__?.onOverlaySplashDone?.()', true).catch(() => {});
        // Release deferred sidecar plugin:// iframes shortly after reveal (staggered),
        // then release deferred enumerateDevices() after a calm idle buffer so neither
        // OOPIF renderer spawns nor MF/WASAPI probes collide with splash or reveal.
        setTimeout(() => {
          if (!hubContents.isDestroyed?.()) {
            void hubContents.executeJavaScript('window.__AGY_RHINE_RELEASE_PLUGIN_IFRAMES__?.()', true).catch(() => {});
          }
        }, 350);
        setTimeout(() => {
          if (!hubContents.isDestroyed?.()) {
            void hubContents.executeJavaScript('window.__AGY_RHINE_RELEASE_MEDIA__?.()', true).catch(() => {});
          }
        }, 1500);
      }
      if (typeof opts.onDone === 'function') {
        try { opts.onDone(); } catch (_) {}
      }
    },
  };

  activeOverlayByWin.set(win, controller);
  if (hubContents) {
    activeOverlayByContents.set(hubContents, controller);
  }

  win.on?.('move', syncBounds);
  win.on?.('moved', syncBounds);
  win.on?.('resize', syncBounds);
  win.on?.('maximize', syncBounds);
  win.on?.('unmaximize', syncBounds);
  win.on?.('enter-full-screen', syncBounds);
  win.on?.('leave-full-screen', syncBounds);
  win.on?.('minimize', onWinHidden);
  win.on?.('hide', onWinHidden);
  win.once?.('closed', onWinClosed);

  splashWin.once?.('ready-to-show', showSplashWindow);
  splashWin.once?.('closed', () => controller.cleanup(true));

  splashContents.on('console-message', (...args) => {
    const message = extractConsoleMessage(args);
    if (!message || controller.cleaned) return;
    if (message === '__AGY_OVERLAY_STARTED__') {
      showSplashWindow();
    } else if (message === '__AGY_OVERLAY_TRANSPARENT__') {
      if (!transparentSet) {
        transparentSet = true;
        removeCoverView();
        try { splashWin.setIgnoreMouseEvents?.(true); } catch (_) {}
      }
    } else if (message === '__AGY_OVERLAY_DONE__') {
      controller.cleanup(true);
    }
  });

  splashContents.once('did-finish-load', () => {
    if (controller.cleaned) return;
    viewLoaded = true;
    if (hubReady) {
      void splashContents.executeJavaScript('window.__AGY_OVERLAY_HUB_READY__?.()', true).catch(() => {});
    }
    if (hubSettled && waitForHubPeak) {
      void splashContents.executeJavaScript('window.__AGY_OVERLAY_HUB_SETTLED__?.()', true).catch(() => {});
    }
    if (!shown && !showFallbackTimer) {
      showFallbackTimer = setTimeout(showSplashWindow, 120);
    }
  });

  splashContents.once('did-fail-load', () => controller.cleanup(true));
  splashContents.once('render-process-gone', () => controller.cleanup(true));

  hardTimer = setTimeout(() => controller.cleanup(true), duration + (waitForHub ? 8500 : 3000));

  const url = `${SPLASH_SCHEME}://app/index.html?id=${encodeURIComponent(sessionId)}`;
  void splashWin.loadURL(url).catch(() => {
    controller.cleanup(true);
  });

  return controller;
}

function launchRhineOverlay(electron, win, opts) {
  if (!win || win.isDestroyed?.()) return null;
  if (!ensureSplashProtocol(electron)) return null;

  // Dispose any previous overlay on this window cleanly
  const prev = activeOverlayByWin.get(win);
  if (prev && !prev.cleaned) {
    try { prev.cleanup(false); } catch (_) {}
  }

  // Launch an independent frameless transparent child BrowserWindow so the splash
  // gets its own OS HWND, ui::Compositor, and D3D11/DirectComposition swap chain,
  // completely isolated from Hub WebContentsView SurfaceSync stalls on cold start.
  return launchRhineWindowOverlay(electron, win, opts);
}

/* ── Fallback Curtain (used for Access mode or if isolated overlay unavailable) ─ */
function buildRhineCurtainHtml(cfg, isLight) {
  const dark = cfg.splashTheme === 'dark' || (cfg.splashTheme !== 'light' && !isLight);
  const acc = resolveAccentColors(cfg);
  const accent = dark ? acc.dark : acc.light;

  if (cfg.splashStyle === 'access') {
    // Act 1 of access mode starts on pure black — instant seamless handoff
    return '<!doctype html><html><head><style>html,body{margin:0;height:100%;background:#000;overflow:hidden;-webkit-app-region:drag;}</style></head><body></body></html>';
  }

  const bg = dark ? '#151517' : '#edece8';
  const ink = dark ? '#ecebe7' : '#141414';
  const dot = dark ? 'rgba(236,235,231,0.06)' : 'rgba(20,20,20,0.09)';
  return `<!doctype html><html><head><style>
    html,body{margin:0;height:100%;overflow:hidden;background-color:${bg};
      background-image:radial-gradient(${dot} 1px,transparent 1.3px);
      background-size:22px 22px;background-position:11px 11px;
      color:${ink};font-family:"Cascadia Mono",Consolas,monospace;
      display:flex;align-items:center;justify-content:center;-webkit-app-region:drag;}
    .box{display:flex;align-items:center;gap:10px;font-size:11px;letter-spacing:.26em;opacity:.72;}
    .sq{width:7px;height:7px;background:${accent};animation:p 1.2s ease-in-out infinite;}
    @keyframes p{50%{opacity:.25}}
  </style></head><body><div class="box"><i class="sq"></i><span>INITIALIZING RHINE TERMINAL</span></div></body></html>`;
}

const pendingCurtains = new WeakMap();

function dropCurtainForContents(contents) {
  const fn = pendingCurtains.get(contents);
  if (typeof fn === 'function') {
    pendingCurtains.delete(contents);
    try { fn(); } catch (_) {}
  }
}

/* ── Optional seamless loadingOverlay wrapper (gracefully degrades if renamed) ── */
(function hookLoadingOverlay() {
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    const exported = origLoad.apply(this, arguments);
    try {
      if (
        request === './loadingOverlay' &&
        exported &&
        typeof exported.attachLoadingOverlay === 'function' &&
        !exported.__agyRhineWrapped
      ) {
        const origAttach = exported.attachLoadingOverlay;
        exported.__agyRhineWrapped = true;
        exported.attachLoadingOverlay = function (win, foregroundColor, backgroundColor) {
          try {
            const cfg = loadConfig();
            if (!shouldPlaySplashNow(cfg)) {
              return origAttach.apply(this, arguments);
            }
            const electron = require('electron');
            const isLight = typeof backgroundColor === 'string' && /^#[defDEF]/i.test(backgroundColor);
            const dark = cfg.splashTheme === 'dark' || (cfg.splashTheme !== 'light' && !isLight);
            const hubContents = resolveHubContents(electron, win);

            // Preferred path for Rhine mode: run full splash in isolated transparent WebContentsView
            if (cfg.splashStyle === 'rhine') {
              const overlay = launchRhineOverlay(electron, win, {
                cfg,
                dark,
                waitForHub: true,
                isStartup: true,
                hubContents,
              });
              if (overlay) {
                splashPlayedThisLaunch = true;
                markPlayedToday();
                if (hubContents) {
                  hubContents.once('did-finish-load', () => {
                    // Safety release in case Hub theme injection is skipped or errors
                    setTimeout(() => overlay.markHubReady(), 1800);
                  });
                } else {
                  setTimeout(() => {
                    overlay.markHubReady();
                    overlay.markHubSettled?.();
                  }, 1200);
                }
                return;
              }
            }

            // Access mode (or graceful fallback): attach lightweight curtain until Hub renderer signals ready
            const view = new electron.WebContentsView({
              webPreferences: { nodeIntegration: false, contextIsolation: true },
            });
            const html = buildRhineCurtainHtml(cfg, isLight);
            void view.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
            win.contentView.addChildView(view);

            const updateBounds = () => {
              if (win.isDestroyed?.() || view.webContents?.isDestroyed?.()) return;
              const [width, height] = win.getContentSize();
              if (width === 0 || height === 0) return;
              view.setBounds({ x: 0, y: 0, width, height });
            };
            updateBounds();
            win.on('resize', updateBounds);

            let cleaned = false;
            let hardTimer = null;
            let fallbackTimer = null;
            const cleanup = () => {
              if (cleaned) return;
              cleaned = true;
              if (hardTimer) clearTimeout(hardTimer);
              if (fallbackTimer) clearTimeout(fallbackTimer);
              try { if (!win.isDestroyed?.()) win.contentView.removeChildView(view); } catch (_) {}
              try { if (!win.isDestroyed?.()) win.off?.('resize', updateBounds); } catch (_) {}
              try { if (!view.webContents?.isDestroyed?.()) view.webContents.close?.(); } catch (_) {}
            };

            if (hubContents) {
              pendingCurtains.set(hubContents, cleanup);
              hubContents.once('did-finish-load', () => {
                fallbackTimer = setTimeout(cleanup, 1800);
              });
            }
            hardTimer = setTimeout(cleanup, 6000);
            win.once?.('closed', cleanup);
            return;
          } catch (err) {
            console.warn('[agy-rhine] Curtain fallback to stock loadingOverlay:', err.message);
            return origAttach.apply(this, arguments);
          }
        };
      }
    } catch (_) {}
    return exported;
  };
})();

/* ── Hub WebContents Injection ────────────────────────────────────────────── */
function isHubCandidateUrl(urlStr) {
  if (typeof urlStr !== 'string' || !urlStr) return false;
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  } catch (_) {
    return false;
  }
}

function buildInitialHubAssets(cfg, willSplash, supportsNativeRhineOverlay) {
  const audio = (willSplash && cfg.splashStyle === 'access' && (cfg.sound || cfg.voice))
    ? loadAudioAssets()
    : {};

  const imageKeys = new Set();
  if (cfg.uiTheme && (cfg.chatBackground === 'diagonal' || cfg.chatBackground === 'random')) {
    imageKeys.add('barsLight');
    imageKeys.add('barsDark');
  }
  if (willSplash && cfg.splashStyle === 'rhine' && !supportsNativeRhineOverlay) {
    imageKeys.add('barsLight');
    imageKeys.add('barsDark');
    imageKeys.add('specimen');
  }
  const images = imageKeys.size > 0 ? loadImageDataUrls(Array.from(imageKeys)) : {};
  return { audio, images };
}

(function attachElectronHook() {
  try {
    const electron = require('electron');
    if (!electron || !electron.app) return;

    electron.app.on('web-contents-created', (_event, contents) => {
      try {
        if (!contents || typeof contents.getType !== 'function') return;
        const type = contents.getType();
        // Only target main Hub WebContents on defaultSession, never <webview>, devtools, or guest partitions
        if (type === 'webview' || type === 'remote' || type === 'backgroundPage') return;
        if (electron.session && contents.session !== electron.session.defaultSession) return;

        let cssKeys = [];
        let windowHooked = false;
        const loadedBundles = { access: false, rhine: false };

        function attachTrayRestoreWatch() {
          if (windowHooked) return;
          try {
            const owner = findOwnerWindowForContents(electron, contents);
            if (!owner) return;
            windowHooked = true;
            let wasHidden = false;
            owner.on('hide', () => { wasHidden = true; });
            owner.on('minimize', () => { wasHidden = true; });
            const triggerRestore = () => {
              if (!wasHidden) return;
              wasHidden = false;
              if (contents.isDestroyed?.()) return;
              setTimeout(() => {
                if (contents.isDestroyed?.()) return;
                void contents.executeJavaScript('window.__AGY_RHINE_API__?.onTrayRestore?.()', true).catch(() => {});
              }, 80);
            };
            owner.on('show', triggerRestore);
            owner.on('restore', triggerRestore);
          } catch (_) {}
        }

        contents.on('console-message', (...args) => {
          const message = extractConsoleMessage(args);
          if (!message) return;
          if (message === '__AGY_RHINE_READY__') {
            dropCurtainForContents(contents);
          } else if (message === '__AGY_RHINE_HUB_SETTLED__') {
            const activeOverlay = activeOverlayByContents.get(contents);
            if (activeOverlay && !activeOverlay.cleaned) {
              activeOverlay.markHubReady?.();
              activeOverlay.markHubSettled?.();
            }
          } else if (message === '__AGY_RHINE_PLAYED__') {
            splashPlayedThisLaunch = true;
            markPlayedToday();
          } else if (message.startsWith('__AGY_RHINE_SAVE__')) {
            const payload = message.slice('__AGY_RHINE_SAVE__'.length);
            if (payload.length <= 32768) {
              try {
                const next = normalizeConfig(JSON.parse(payload));
                writeJsonAtomic(CONFIG_PATH, next);
              } catch (err) {
                console.warn('[agy-rhine] Ignoring invalid config save:', err.message);
              }
            }
          } else if (message.startsWith('__AGY_RHINE_PLAY_OVERLAY__')) {
            const payload = message.slice('__AGY_RHINE_PLAY_OVERLAY__'.length);
            if (payload.length <= 16384) {
              try {
                const req = JSON.parse(payload);
                const owner = findOwnerWindowForContents(electron, contents);
                const baseCfg = loadConfig();
                const mergedCfg = normalizeConfig(Object.assign({}, baseCfg, req.overrideOpts || {}));
                const dark = req.dark !== undefined ? Boolean(req.dark) : mergedCfg.splashTheme === 'dark';
                const overlay = owner ? launchRhineOverlay(electron, owner, {
                  cfg: mergedCfg,
                  dark,
                  waitForHub: false,
                  isStartup: false,
                  hubContents: contents,
                }) : null;
                if (!overlay && !contents.isDestroyed?.()) {
                  void contents.executeJavaScript('window.__AGY_RHINE_API__?.onOverlaySplashFallback?.()', true).catch(() => {});
                }
              } catch (err) {
                console.warn('[agy-rhine] Overlay playback request failed:', err.message);
                if (!contents.isDestroyed?.()) {
                  void contents.executeJavaScript('window.__AGY_RHINE_API__?.onOverlaySplashFallback?.()', true).catch(() => {});
                }
              }
            }
          } else if (message.startsWith('__AGY_RHINE_NEED_ASSETS__')) {
            const kind = message.slice('__AGY_RHINE_NEED_ASSETS__'.length).trim();
            try {
              const patch = {};
              if (kind === 'audio' || kind === 'all') {
                patch.audio = loadAudioAssets();
              }
              if (kind === 'images' || kind === 'all') {
                patch.images = loadImageDataUrls(['barsLight', 'barsDark', 'specimen']);
              }
              if ((patch.audio || patch.images) && !contents.isDestroyed?.()) {
                const js = 'window.__AGY_RHINE_API__?.receiveAssets?.(' + safeJsonForScript(patch) + ');';
                void contents.executeJavaScript(js, true).catch(() => {});
              }
            } catch (err) {
              console.warn('[agy-rhine] Lazy asset injection failed:', err.message);
            }
          } else if (message.startsWith('__AGY_RHINE_NEED_BUNDLE__')) {
            const kind = message.slice('__AGY_RHINE_NEED_BUNDLE__'.length).trim();
            if (kind === 'access' || kind === 'rhine') {
              void (async () => {
                try {
                  if (contents.isDestroyed?.()) return;
                  if (!loadedBundles[kind]) {
                    const cssName = kind === 'access' ? 'splash-access.css' : 'splash-rhine.css';
                    const jsName = kind === 'access' ? 'splash-access.js' : 'splash-rhine.js';
                    const k = await contents.insertCSS(readSrcFile(cssName));
                    if (k) cssKeys.push(k);
                    await contents.executeJavaScript(readSrcFile(jsName), true);
                    loadedBundles[kind] = true;
                  }
                  if (!contents.isDestroyed?.()) {
                    const js = 'window.__AGY_RHINE_API__?.receiveBundle?.(' + JSON.stringify(kind) + ');';
                    await contents.executeJavaScript(js, true);
                  }
                } catch (err) {
                  console.warn('[agy-rhine] Lazy bundle injection failed (' + kind + '):', err.message);
                }
              })();
            }
          }
        });

        const injectIntoHub = async () => {
          try {
            if (contents.isDestroyed?.()) return;
            const url = contents.getURL?.() || '';
            if (!isHubCandidateUrl(url)) return;

            const cfg = loadConfig();
            const activeOverlay = activeOverlayByContents.get(contents);
            const overlayActive = Boolean(activeOverlay && !activeOverlay.cleaned);
            const willSplash = overlayActive ? false : shouldPlaySplashNow(cfg);
            const supportsNativeRhineOverlay = ensureSplashProtocol(electron);

            // Clear old inserted CSS on reload so edits take effect cleanly
            for (const key of cssKeys) {
              try { await contents.removeInsertedCSS(key); } catch (_) {}
            }
            cssKeys = [];
            loadedBundles.access = false;
            loadedBundles.rhine = false;

            const fastCache = Boolean(overlayActive && activeOverlay.isStartup);
            const needAccessBundle = willSplash && cfg.splashStyle === 'access';
            const needRhineBundle = willSplash && cfg.splashStyle === 'rhine' && !supportsNativeRhineOverlay;

            const cssParts = [readSrcFile('theme.css', fastCache), readSrcFile('resume-fx.css', fastCache)];
            if (needAccessBundle) cssParts.push(readSrcFile('splash-access.css', fastCache));
            if (needRhineBundle) cssParts.push(readSrcFile('splash-rhine.css', fastCache));

            const key = await contents.insertCSS(cssParts.join('\n\n'));
            if (key) cssKeys.push(key);

            const assets = buildInitialHubAssets(cfg, willSplash, supportsNativeRhineOverlay);
            const appVersion = resolveAppVersion(electron);

            const bootPayload = {
              config: cfg,
              assets: assets,
              appVersion: appVersion,
              shouldPlaySplash: willSplash,
              overlaySplashActive: overlayActive,
              supportsNativeRhineOverlay: supportsNativeRhineOverlay,
              isPreview: false,
            };

            const scriptParts = [
              'window.__AGY_RHINE_BOOT__ = ' + safeJsonForScript(bootPayload) + ';',
              readSrcFile('defaults.js', fastCache),
            ];
            if (needAccessBundle) {
              scriptParts.push(readSrcFile('splash-access.js', fastCache));
              loadedBundles.access = true;
            }
            if (needRhineBundle) {
              scriptParts.push(readSrcFile('splash-rhine.js', fastCache));
              loadedBundles.rhine = true;
            }
            scriptParts.push(readSrcFile('renderer.js', fastCache));

            await contents.executeJavaScript(scriptParts.join('\n;\n'), true);
            attachTrayRestoreWatch();

            // Notify isolated startup splash that Hub CSS/theme is ready to be revealed,
            // and on cold startup probe Hub until its React/i18n/GPU first-paint peak settles.
            if (overlayActive) {
              const armHubFinish = () => {
                setTimeout(() => activeOverlay.markHubReady(), 350);
                if (activeOverlay.isStartup && !contents.isDestroyed?.()) {
                  void contents.executeJavaScript(STARTUP_HUB_SETTLE_PROBE_SCRIPT, true).catch(() => {
                    activeOverlay.markHubSettled?.();
                  });
                }
              };
              if (activeOverlay.cleaned) {
                void contents.executeJavaScript('window.__AGY_RHINE_API__?.onOverlaySplashDone?.()', true).catch(() => {});
              } else if (contents.isLoading?.()) {
                contents.once('did-finish-load', armHubFinish);
              } else {
                armHubFinish();
              }
            }
          } catch (err) {
            console.warn('[agy-rhine] Injection failed (non-fatal):', err.message);
            dropCurtainForContents(contents);
            const activeOverlay = activeOverlayByContents.get(contents);
            if (activeOverlay && !activeOverlay.cleaned) {
              activeOverlay.markHubReady();
              activeOverlay.markHubSettled?.();
            }
          }
        };

        contents.on('dom-ready', () => {
          const activeOverlay = activeOverlayByContents.get(contents);
          if (activeOverlay && !activeOverlay.cleaned && activeOverlay.isStartup && isHubCandidateUrl(contents.getURL?.() || '')) {
            // Defer cold-start media device enumeration (VideoCaptureService / AudioService)
            // and hidden sidecar plugin:// aux-pane iframes until after the startup splash
            // completes so neither MF/WASAPI probes nor simultaneous OOPIF renderer spawns
            // contend on the shared gpu-process mid-animation.
            void contents.executeJavaScript(
              STARTUP_MEDIA_GATE_SCRIPT + '\n' + STARTUP_PLUGIN_IFRAME_GATE_SCRIPT + '\n' + STARTUP_HUB_SETTLE_PROBE_SCRIPT,
              true
            ).catch(() => {});
          }
          // Inject theme CSS + lightweight renderer hook immediately at dom-ready
          // while the Hub DOM is still empty, so Hub mounts once with Rhine tokens.
          void injectIntoHub();
        });
      } catch (err) {
        console.warn('[agy-rhine] web-contents-created hook error:', err.message);
      }
    });

    // Pre-warm theme & splash source files into RAM before the first window opens
    prewarmStartupFiles();
    console.log('[agy-rhine] Rhine Lab theme & splash hook active (root: ' + ROOT_DIR + ')');
  } catch (err) {
    console.warn('[agy-rhine] Failed to attach Electron hook:', err.message);
  }
})();
