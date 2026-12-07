/* ============================================================================
 * agy-rhine-theme — Mode 2: Rhine Lab Terminal 4.5s Boot Splash
 * Ported & adapted for Antigravity Desktop from dsh-rhine-splash.
 * ========================================================================== */
(function () {
  'use strict';

  var ID = 'rhine-splash';
  var BASE_MS = 4500;
  var REDUCED_HOLD_MS = 900;
  var REDUCED_EXIT_MS = 320;
  var ACCESS_FROM = 'REQUESTING ACCESS';
  var ACCESS_TO = 'PERMISSION AUTHORIZED';
  var RAIL = ['ACCESS', 'IDENTITY', 'MODULES', 'SESSION', 'TERMINAL'];
  var BEAT = { grant: 1250, tiles: 2550, session: 2950, ready: 3300 };
  var RAIL_AT = [500, BEAT.grant, BEAT.tiles, BEAT.session, BEAT.ready];
  var PROGRESS = [[0, 0], [300, 0.05], [BEAT.grant, 0.24], [BEAT.tiles, 0.56], [BEAT.session, 0.8], [BEAT.ready, 0.97]];
  var LINK = [[BEAT.tiles, 0], [BEAT.session, 0.55], [BEAT.ready, 0.97]];
  var TILES = [
    ['GEM', 'GEMINI CORE'],
    ['MCP', 'CONNECTOR BUS'],
    ['SBX', 'SANDBOX'],
    ['CTX', 'CONTEXT STORE'],
    ['AGT', 'AGENT ENGINE'],
  ];
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+/<>=';

  var activeInstance = null;
  var lastExit = '';

  function mount(cfg, assets, hooks) {
    if (activeInstance) {
      try { activeInstance.dispose(); } catch (_) {}
      activeInstance = null;
    }

    var C = Object.assign({}, cfg || {});
    var A = assets || {};
    var H = hooks || {};
    var doc = document;
    if (!doc.body) return null;

    var EXITS = {
      doors: { ms: 820 },
      decode: { ms: 1100, run: decodeExit },
      glitch: { ms: 720, run: glitchExit },
      iris: { ms: 1100, run: irisExit },
    };

    var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };
    var matches = function (q) { try { return matchMedia(q).matches; } catch (_) { return false; } };
    var dark = C.resolvedDark === true;
    var reduced = matches('(prefers-reduced-motion: reduce)');
    var accent = C.resolvedAccent || (dark ? '#f0893e' : '#e46f24');

    function pickExit(value) {
      var keys = Object.keys(EXITS);
      if (keys.includes(value)) { lastExit = value; return value; }
      var choices = keys.filter(function (k) { return k !== lastExit; });
      var chosen = choices[Math.floor(Math.random() * choices.length)];
      lastExit = chosen;
      return chosen;
    }

    var exitName = reduced ? 'fade' : pickExit(C.rhineExit || 'random');
    var exitMs = reduced ? REDUCED_EXIT_MS : EXITS[exitName].ms;
    var duration = clamp(Number(C.rhineDuration) || BASE_MS, 1500, 15000);
    var speed = clamp(duration / BASE_MS, 0.45, 2);
    var exitAt = reduced ? REDUCED_HOLD_MS : Math.max(duration - exitMs, 600);
    var title = (C.rhineTitle || 'ANTIGRAVITY').trim();
    var subtitle = (C.rhineSubtitle || 'RHINE LAB STYLE · AGENTIC INTELLIGENCE DIVISION').trim();
    var code = (C.rhineCode || 'RL-AGY/0.1').trim();
    var footer = (C.footer || 'POWERED BY GEMINI').trim();

    var prng = function (seed) {
      var s = 2166136261;
      for (var i = 0; i < seed.length; i++) s = Math.imul(s ^ seed.charCodeAt(i), 16777619) >>> 0;
      return function () { return (s = (Math.imul(s, 1103515245) + 12345) >>> 0); };
    };

    var barcode = function (seed, width, height) {
      width = width || 148; height = height || 20;
      var next = prng(seed);
      var x = 0, rects = '';
      while (x < width) {
        var r = next();
        var bar = 1 + ((r >>> 27) % 3);
        if (x + bar > width) break;
        rects += '<rect x="' + x + '" width="' + bar + '" height="' + height + '"/>';
        x += bar + 1 + ((r >>> 23) % 3);
      }
      return '<svg class="rl-barcode" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" aria-hidden="true">' + rects + '</svg>';
    };

    var bezel = [-30, 150].flatMap(function (from) {
      return Array.from({ length: 13 }, function (_, i) {
        var a = ((from + i * 5) * Math.PI) / 180;
        var r0 = i % 12 ? 94 : 91;
        var at = function (r) { return (110 + r * Math.cos(a)).toFixed(2) + ' ' + (110 + r * Math.sin(a)).toFixed(2); };
        return 'M' + at(r0) + 'L' + at(98);
      });
    }).join('');

    var emblem =
      '<svg class="rl-e" viewBox="0 0 220 220" aria-hidden="true">' +
        '<path class="rl-e-ticks" d="M110 10V2M110 210V218M10 110H2M210 110H218"/>' +
        '<path class="rl-e-bezel" d="' + bezel + '"/>' +
        '<circle class="rl-e-ring" cx="110" cy="110" r="90" pathLength="1" transform="rotate(-90 110 110)"/>' +
        '<g class="rl-e-orbit"><rect class="rl-e-lead" x="107" y="17" width="6" height="6"/></g>' +
        '<g class="rl-e-mech">' +
          '<circle class="rl-e-arc" cx="110" cy="110" r="90" pathLength="360" stroke-dasharray="40 320" transform="rotate(-80 110 110)"/>' +
          '<path class="rl-e-hex" pathLength="1" d="M151.57 86V134L110 158L68.43 134V86L110 62"/>' +
          '<path class="rl-e-seal" pathLength="1" d="M110 62L151.57 86"/>' +
        '</g>' +
        '<rect class="rl-e-core" x="102" y="102" width="16" height="16"/>' +
      '</svg>';

    var accessSvg =
      '<svg class="rl-access-ring" viewBox="0 0 240 240" aria-hidden="true">' +
        '<circle class="rl-ar-faint" cx="120" cy="120" r="104"/>' +
        '<g class="rl-ar-arcs">' +
          '<circle cx="120" cy="120" r="104" pathLength="360" stroke-dasharray="46 314" transform="rotate(200 120 120)"/>' +
          '<circle cx="120" cy="120" r="104" pathLength="360" stroke-dasharray="46 314" transform="rotate(20 120 120)"/>' +
        '</g>' +
      '</svg>';

    var railHtml = RAIL.map(function (label, i) {
      return '<div class="rl-rail-item" style="--i:' + i + ';--at:' + RAIL_AT[i] + '"><span class="rl-rail-mk"></span><span class="rl-rail-no">0' + (i + 1) + '</span><span class="rl-rail-tx">' + label + '</span><i class="rl-rail-bar"></i></div>';
    }).join('');

    var tilesHtml = TILES.map(function (t, i) {
      return '<div class="rl-tile' + (i === 0 ? ' rl-tile--hot' : '') + '" style="--i:' + i + '"><span class="rl-tile-no">M-0' + (i + 1) + '</span><span class="rl-tile-ab">' + t[0] + '</span><span class="rl-tile-cap">' + t[1] + '</span></div>';
    }).join('');

    var old = doc.getElementById(ID);
    if (old) old.remove();

    var root = doc.createElement('div');
    root.id = ID;
    root.className = 'rl-root';
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.exit = exitName;
    root.setAttribute('aria-hidden', 'true');
    root.style.setProperty('--rl-accent', accent);
    root.style.setProperty('--rl-k', String(speed));
    if (A.images) {
      if (A.images.barsLight) root.style.setProperty('--rl-img-bars-light', 'url("' + A.images.barsLight + '")');
      if (A.images.barsDark) root.style.setProperty('--rl-img-bars-dark', 'url("' + A.images.barsDark + '")');
      if (A.images.specimen) root.style.setProperty('--rl-img-specimen', 'url("' + A.images.specimen + '")');
    }
    if (reduced) root.classList.add('is-reduced');

    var poweredParts = footer.split(/\s+/);
    var poweredLead = poweredParts.length > 1 ? poweredParts.slice(0, -1).join(' ') + ' ' : '';
    var poweredBold = poweredParts[poweredParts.length - 1] || 'GEMINI';

    root.innerHTML =
      '<div class="rl-door rl-door--top"></div>' +
      '<div class="rl-door rl-door--bottom"></div>' +
      '<div class="rl-seam"></div>' +
      '<div class="rl-stage">' +
        '<div class="rl-drag"></div>' +
        '<div class="rl-field"></div>' +
        '<div class="rl-watermark"></div>' +
        '<i class="rl-orbit rl-orbit--1"></i><i class="rl-orbit rl-orbit--2"></i>' +
        '<i class="rl-corner rl-corner--tl"></i><i class="rl-corner rl-corner--tr"></i>' +
        '<i class="rl-corner rl-corner--bl"></i><i class="rl-corner rl-corner--br"></i>' +
        '<i class="rl-reg rl-reg--a"></i><i class="rl-reg rl-reg--b"></i><i class="rl-reg rl-reg--c"></i>' +
        '<div class="rl-top">' +
          '<div class="rl-top-l">' +
            '<span class="rl-sq"></span>' +
            '<span class="rl-status"><span class="rl-status-a">REQUESTING ACCESS</span><span class="rl-status-b">ACCESS GRANTED</span><span class="rl-status-c">TERMINAL READY</span></span>' +
            '<span class="rl-dim">// 启动序列</span>' +
          '</div>' +
          '<div class="rl-top-r"><span class="rl-live"><i></i>LIVE</span><span class="rl-code"></span><span class="rl-clock"></span></div>' +
        '</div>' +
        '<div class="rl-lockup">' +
          '<div class="rl-lk-1"></div>' +
          '<div class="rl-lk-2">SYNTHESIZE INTELLIGENCE</div>' +
          '<div class="rl-lk-3">AGENT <b>OS</b></div>' +
        '</div>' +
        '<div class="rl-rail"><i class="rl-rail-line"></i><i class="rl-rail-sig"></i>' + railHtml + '</div>' +
        '<div class="rl-access">' +
          accessSvg +
          '<i class="rl-access-dot rl-access-dot--t"></i><i class="rl-access-dot rl-access-dot--b"></i>' +
          '<div class="rl-access-text">' + ACCESS_FROM + '<span class="rl-ellipsis">...</span></div>' +
          '<div class="rl-access-sub"><i></i>ID CONFIRMED</div>' +
        '</div>' +
        '<div class="rl-center">' +
          '<i class="rl-handoff"></i>' +
          '<div class="rl-emblem">' +
            '<i class="rl-gl rl-gl--h"></i><i class="rl-gl rl-gl--v1"></i><i class="rl-gl rl-gl--v2"></i>' +
            emblem +
          '</div>' +
          '<div class="rl-divider"></div>' +
          '<div class="rl-text">' +
            '<div class="rl-panel"><i></i><i></i><i></i><i></i><span class="rl-panel-id">PANEL-A1</span></div>' +
            '<div class="rl-over"><span class="rl-sq"></span><span>ACCESS LEVEL // INTERNAL</span></div>' +
            '<div class="rl-w rl-w1">WELCOME TO</div>' +
            '<div class="rl-title"></div>' +
            '<div class="rl-w rl-w2">INTERNAL TERMINAL</div>' +
            '<div class="rl-bar"><i class="rl-bar-fill"></i><i class="rl-bar-head"></i></div>' +
            '<div class="rl-sub"></div>' +
            '<div class="rl-tiles">' + tilesHtml + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rl-specimen">' +
          '<div class="rl-spec-label"><b>LAB-01</b><span>SPECIMEN · CELL CULTURE</span></div>' +
          '<i class="rl-spec-lead"></i>' +
          '<div class="rl-spec-view"><i class="rl-spec-scan"></i></div>' +
          '<div class="rl-spec-data"><span>MAG ×4.0K</span><span>HV 12.0 kV</span><span>WD 8.2 mm</span></div>' +
          '<div class="rl-spec-scale"><i></i>50 µm</div>' +
        '</div>' +
        '<div class="rl-file">' +
          '<i class="rl-file-lead"></i>' +
          '<div class="rl-file-box">' +
            '<div>FILE NUMBER: <b class="rl-file-no"></b></div>' +
            '<div>CONFIDENTIALITY: <b>INTERNAL</b></div>' +
          '</div>' +
          '<div class="rl-redact"><i style="--w:92%"></i><i style="--w:68%"></i><i class="rl-redact--h" style="--w:80%"></i></div>' +
          '<div class="rl-code-row">' + barcode(code) + '<span class="rl-code-tx"></span></div>' +
        '</div>' +
        '<div class="rl-foot-r">' +
          '<div class="rl-caution"><i></i><span>CAUTION · AUTHORIZED PERSONNEL ONLY</span></div>' +
          '<div class="rl-prog">' +
            '<div class="rl-prog-head"><span class="rl-prog-label">LOADING</span><span class="rl-pct">000</span><span class="rl-pct-unit">%</span></div>' +
            '<div class="rl-prog-bar"><i></i></div>' +
            '<div class="rl-prog-ticks"></div>' +
          '</div>' +
          '<div class="rl-powered">' + poweredLead + '<b>' + poweredBold + '</b><i></i></div>' +
        '</div>' +
        '<div class="rl-hint">点击任意处跳过 · CLICK TO SKIP</div>' +
      '</div>';

    var $ = function (sel) { return root.querySelector(sel); };
    var spell = function (host, value, cls) {
      var glyphs = Array.from(value);
      host.textContent = '';
      var frag = doc.createDocumentFragment();
      var spans = glyphs.map(function (glyph, i) {
        var span = doc.createElement('span');
        span.className = glyph === ' ' ? (cls + ' ' + cls + '--sp') : cls;
        span.style.setProperty('--i', String(i));
        span.textContent = glyph === ' ' ? '\u00a0' : glyph;
        frag.appendChild(span);
        return span;
      });
      host.appendChild(frag);
      host.style.setProperty('--n', String(glyphs.length));
      return spans;
    };

    spell($('.rl-title'), title, 'rl-ch');
    var sub = $('.rl-sub');
    spell(sub, subtitle, 'rl-sc');
    sub.append(Object.assign(doc.createElement('span'), { className: 'rl-caret' }));
    $('.rl-lk-1').textContent = title;
    $('.rl-watermark').textContent = title.split(/\s+/)[0];
    $('.rl-code').textContent = code;
    $('.rl-file-no').textContent = 'AGY-' + (code.replace(/[^0-9A-Z]/gi, '').slice(-4).toUpperCase() || '0001');
    $('.rl-code-tx').textContent = code;
    if (C.allowSkip === false) $('.rl-hint').remove();

    var clock = $('.rl-clock');
    var pct = $('.rl-pct');
    var barEl = $('.rl-bar');
    var progBarEl = $('.rl-prog-bar');
    var lastP = '';
    var lastQ = '';
    var lastPctText = '';
    var pad = function (n, w) { return String(n).padStart(w || 2, '0'); };
    var renderClock = function () {
      var d = new Date();
      clock.textContent = d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    };
    renderClock();

    doc.body.append(root);

    var started = false, leaving = false, destroyed = false;
    var leaveScheduled = false;
    var beforeLeaveNotified = false;
    var hostReady = !H.waitForHostReady;
    var waitingForHost = false;
    var maxHostWaitMs = Number(H.maxHostWaitMs) > 0 ? Number(H.maxHostWaitMs) : 2500;
    var hostStartReady = !H.waitForHostStart;
    var waitingForHostStart = false;
    var maxHostStartWaitMs = Number(H.maxHostStartWaitMs) > 0 ? Number(H.maxHostStartWaitMs) : 3100;
    var t0 = 0, frame = 0, exitFrame = 0, leaveAt = 0;
    var meters = [0, 0];
    var timers = [];
    var bakedFieldCanvas = null;
    var preppedDecode = null;
    var later = function (fn, ms) { timers.push(setTimeout(fn, ms)); };

    function notifyBeforeLeave() {
      if (beforeLeaveNotified || destroyed) return;
      beforeLeaveNotified = true;
      if (typeof H.onBeforeLeave === 'function') {
        try { H.onBeforeLeave(); } catch (_) {}
      }
    }

    function bakeFieldCanvas(img) {
      try {
        var field = $('.rl-field');
        if (!field || !img || !img.naturalWidth || !img.naturalHeight) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        var vw = Math.max(320, window.innerWidth || 1280);
        var vh = Math.max(240, window.innerHeight || 720);
        var targetW = Math.min(img.naturalWidth, Math.ceil(vw * 0.74 * dpr));
        var targetH = Math.min(img.naturalHeight, Math.ceil(vh * dpr));
        if (targetW < 64 || targetH < 64) return;
        var canvas = doc.createElement('canvas');
        canvas.className = 'rl-field-canvas';
        canvas.width = targetW;
        canvas.height = targetH;
        var ctx = canvas.getContext('2d');
        if (!ctx) return;
        // Exact equivalent of CSS `right center / cover no-repeat`
        var scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
        var drawW = img.naturalWidth * scale;
        var drawH = img.naturalHeight * scale;
        var dx = targetW - drawW;
        var dy = (targetH - drawH) * 0.5;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        // Bake `-webkit-mask-image: linear-gradient(to right, transparent, #000 38%)`
        ctx.globalCompositeOperation = 'destination-in';
        var grad = ctx.createLinearGradient(0, 0, targetW, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.38, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.globalCompositeOperation = 'source-over';
        field.textContent = '';
        field.appendChild(canvas);
        field.classList.add('has-baked-field');
        bakedFieldCanvas = canvas;
      } catch (_) {}
    }

    function preloadNeededImages(cb) {
      var items = [];
      if (A.images) {
        var bars = dark ? A.images.barsDark : A.images.barsLight;
        if (bars) items.push({ src: bars, isBars: true });
        if (A.images.specimen) items.push({ src: A.images.specimen, isBars: false });
      }
      if (!items.length || typeof Image !== 'function') {
        cb();
        return;
      }
      var settled = false;
      var remaining = items.length;
      var finish = function () {
        if (settled || destroyed) return;
        settled = true;
        cb();
      };
      var oneDone = function (item, img) {
        if (!destroyed && item.isBars && img) {
          bakeFieldCanvas(img);
        }
        remaining -= 1;
        if (remaining <= 0) finish();
      };
      later(finish, 360);
      items.forEach(function (item) {
        try {
          var img = new Image();
          img.decoding = 'async';
          img.src = item.src;
          var done = function () { oneDone(item, img); };
          if (typeof img.decode === 'function') {
            img.decode().then(done, done);
          } else if (img.complete) {
            done();
          } else {
            img.onload = done;
            img.onerror = done;
          }
        } catch (_) {
          oneDone(item, null);
        }
      });
    }
    var easeInOut = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
    var along = function (stops, ms) {
      if (ms <= stops[0][0]) return stops[0][1];
      for (var i = 1; i < stops.length; i++) {
        if (ms <= stops[i][0]) {
          return stops[i - 1][1] + (stops[i][1] - stops[i - 1][1]) * easeInOut((ms - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
        }
      }
      return stops[stops.length - 1][1];
    };

    var accessText = $('.rl-access-text');
    var scramble = null;
    function startScramble() {
      if (destroyed) return;
      var spans = spell(accessText, ACCESS_TO, 'rl-ac');
      var next = prng(ACCESS_TO + Date.now());
      var begin = performance.now();
      var settleAt = spans.map(function (_, i) { return (100 + i * 18 + (next() % 80)) * speed; });
      var rawState = new Uint8Array(spans.length);
      scramble = { spans: spans, begin: begin, settleAt: settleAt, next: next, flickAt: 0, rawState: rawState };
    }
    function stepScramble(now) {
      if (!scramble) return;
      var elapsed = now - scramble.begin;
      var flick = now >= scramble.flickAt;
      if (flick) scramble.flickAt = now + 45;
      var pending = 0;
      var spans = scramble.spans;
      var settleAt = scramble.settleAt;
      var rawState = scramble.rawState;
      for (var i = 0; i < spans.length; i++) {
        var target = ACCESS_TO[i];
        if (target === ' ') continue;
        var span = spans[i];
        if (elapsed >= settleAt[i]) {
          if (rawState[i] !== 2) {
            rawState[i] = 2;
            if (span.textContent !== target) span.textContent = target;
            span.classList.remove('is-raw');
          }
        } else {
          pending++;
          if (flick) span.textContent = GLYPHS[scramble.next() % GLYPHS.length];
          if (rawState[i] !== 1) {
            rawState[i] = 1;
            span.classList.add('is-raw');
          }
        }
      }
      if (pending === 0) scramble = null;
    }

    function tick() {
      if (destroyed) return;
      var now = performance.now();
      var elapsed = now - t0;
      var ms = elapsed / speed;
      var p, q;
      if (reduced) { p = easeInOut(Math.min(1, elapsed / exitAt)) * 0.97; q = 1; }
      else if (ms < BEAT.ready) { p = along(PROGRESS, ms); q = along(LINK, ms); }
      else { p = q = Math.min(0.99, 0.97 + (ms - BEAT.ready) / 60000); }
      if (leaving) {
        var k = easeInOut(Math.min(1, (now - leaveAt) / 200));
        p = meters[0] + (1 - meters[0]) * k;
        q = meters[1] + (1 - meters[1]) * k;
      } else {
        meters = [p, q];
      }
      var pStr = (Math.round(p * 500) / 500).toFixed(3);
      var qStr = (Math.round(q * 500) / 500).toFixed(3);
      var pctStr = pad(Math.round(p * 100), 3);
      if (pStr !== lastP) {
        lastP = pStr;
        if (progBarEl) progBarEl.style.setProperty('--rl-p', pStr);
      }
      if (qStr !== lastQ) {
        lastQ = qStr;
        if (barEl) barEl.style.setProperty('--rl-q', qStr);
      }
      if (pctStr !== lastPctText) {
        lastPctText = pctStr;
        pct.textContent = pctStr;
      }
      stepScramble(now);
      frame = requestAnimationFrame(tick);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(exitFrame);
      window.removeEventListener('keydown', onKey, true);
      root.remove();
      if (activeInstance && activeInstance.root === root) activeInstance = null;
      if (typeof H.onDone === 'function') {
        var cb = H.onDone; H.onDone = null;
        try { cb(); } catch (_) {}
      }
    }

    function runLeaveNow() {
      if (destroyed) return;
      leaveAt = performance.now();
      if (!reduced && EXITS[exitName] && EXITS[exitName].run) {
        try { EXITS[exitName].run(); } catch (_) { root.dataset.exit = 'fade'; }
      }
      root.classList.add('is-leaving');
      later(destroy, exitMs + 60);
    }

    function leave() {
      if (leaving || destroyed) return;
      leaving = true;
      waitingForHost = false;
      notifyBeforeLeave();
      runLeaveNow();
    }

    function tryScheduledLeave() {
      if (leaving || destroyed || leaveScheduled) return;
      leaveScheduled = true;
      if (hostReady) {
        leave();
        return;
      }
      notifyBeforeLeave();
      waitingForHost = true;
      later(function () {
        if (waitingForHost && !leaving && !destroyed) {
          waitingForHost = false;
          leave();
        }
      }, maxHostWaitMs);
    }

    function setHostReady() {
      hostReady = true;
      if (waitingForHost && !leaving && !destroyed) {
        waitingForHost = false;
        leave();
      }
    }

    function buildDecodePrep() {
      var width = Math.max(1, innerWidth), height = Math.max(1, innerHeight);
      var ratio = Math.min(devicePixelRatio || 1, 1.25);
      var style = getComputedStyle(root);
      var bg = style.getPropertyValue('--rl-bg').trim() || (dark ? '#151517' : '#edece8');
      var ink = style.getPropertyValue('--rl-ink').trim() || (dark ? '#ecebe7' : '#141414');
      var acc = style.getPropertyValue('--rl-accent').trim() || accent;
      var glyphs = '0123456789ABCDEF<>/{}[]=+*#';

      // Target ~2,600 cells so even full beat-shuffle frames stay under 4ms on 2K/4K displays
      var cellScale = Math.max(1, Math.sqrt((width * height) / (1152 * 720)));
      var cellW = Math.round(16 * cellScale);
      var cellH = Math.round(20 * cellScale);
      var cellPxW = Math.max(8, Math.round(cellW * ratio));
      var cellPxH = Math.max(10, Math.round(cellH * ratio));
      var canvasW = Math.round(width * ratio);
      var canvasH = Math.round(height * ratio);
      var cols = Math.ceil(canvasW / cellPxW);
      var rows = Math.ceil(canvasH / cellPxH);
      var count = cols * rows;
      var fontPx = Math.max(9, Math.round(11.5 * cellScale * ratio));

      var canvas = doc.createElement('canvas');
      canvas.className = 'rl-decode';
      canvas.width = canvasW;
      canvas.height = canvasH;
      canvas.style.opacity = '0';
      var ctx = canvas.getContext('2d');
      if (!ctx) return null;
      // Touch the 2D surface once so GPU backing store allocates during pre-warm, not exit
      ctx.clearRect(0, 0, 1, 1);

      // Pre-render 27 glyphs x 3 style rows at exact integer backing-store pixels (1:1 GPU blit)
      var atlas = doc.createElement('canvas');
      atlas.width = cellPxW * glyphs.length;
      atlas.height = cellPxH * 3;
      var actx = atlas.getContext('2d');
      if (actx) {
        actx.font = '500 ' + fontPx + 'px "Cascadia Mono", Consolas, monospace';
        actx.textBaseline = 'middle';
        actx.textAlign = 'center';
        var styles = [
          { color: ink, alpha: 0.55 },
          { color: acc, alpha: 0.85 },
          { color: acc, alpha: 1.0 },
        ];
        for (var sIdx = 0; sIdx < styles.length; sIdx++) {
          actx.fillStyle = styles[sIdx].color;
          actx.globalAlpha = styles[sIdx].alpha;
          var gy = sIdx * cellPxH + cellPxH * 0.5;
          for (var gIdx = 0; gIdx < glyphs.length; gIdx++) {
            actx.fillText(glyphs[gIdx], gIdx * cellPxW + cellPxW * 0.5, gy);
          }
        }
      }

      var encodeAt = new Float32Array(count), clearAt = new Float32Array(count), seeds = new Float32Array(count);
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var i = r * cols + c, x = c / cols;
          encodeAt[i] = x * 260 + Math.random() * 40;
          var wobble = 50 * Math.sin(r * 0.32) + 18 * Math.sin(r * 1.9);
          clearAt[i] = clamp(320 + x * 560 + (Math.random() - 0.5) * 110 + wobble, 320, 1040);
          seeds[i] = Math.random();
        }
      }
      root.append(canvas);
      return {
        width: width,
        height: height,
        ratio: ratio,
        canvas: canvas,
        ctx: ctx,
        canvasW: canvasW,
        canvasH: canvasH,
        bg: bg,
        glyphs: glyphs,
        glyphCount: glyphs.length,
        cellPxW: cellPxW,
        cellPxH: cellPxH,
        cols: cols,
        rows: rows,
        count: count,
        atlas: atlas,
        actx: actx,
        encodeAt: encodeAt,
        clearAt: clearAt,
        seeds: seeds,
      };
    }

    function prepareDecodeExit() {
      if (destroyed || reduced || exitName !== 'decode' || preppedDecode) return;
      try { preppedDecode = buildDecodePrep(); } catch (_) { preppedDecode = null; }
    }

    function decodeExit() {
      var ratio = Math.min(devicePixelRatio || 1, 1.25);
      var prep = preppedDecode;
      if (prep && (prep.width !== innerWidth || prep.height !== innerHeight || prep.ratio !== ratio)) {
        try { prep.canvas.remove(); } catch (_) {}
        prep = null;
        preppedDecode = null;
      }
      if (!prep) {
        prep = buildDecodePrep();
      }
      if (!prep) throw new Error('no 2d ctx');
      preppedDecode = null;

      var canvas = prep.canvas;
      var ctx = prep.ctx;
      var canvasW = prep.canvasW, canvasH = prep.canvasH;
      var bg = prep.bg, glyphCount = prep.glyphCount;
      var cellPxW = prep.cellPxW, cellPxH = prep.cellPxH;
      var cols = prep.cols, rows = prep.rows, count = prep.count;
      var atlas = prep.atlas, actx = prep.actx;
      var encodeAt = prep.encodeAt, clearAt = prep.clearAt, seeds = prep.seeds;
      var cellState = new Uint8Array(count); // 0=pending, 1=active, 2=cleared
      var cellEdge = new Uint8Array(count);  // 0=normal, 1=hot edge

      canvas.style.opacity = '1';

      var hash = function (seed, beat) {
        var val = (Math.floor(seed * 0xffffffff) ^ Math.imul(beat + 1, 0x9e3779b9)) >>> 0;
        val = Math.imul(val ^ (val >>> 16), 0x45d9f3b);
        return (val ^ (val >>> 16)) >>> 0;
      };
      var drawSingleCell = function (idx, c, r, beat, edge) {
        var dx = c * cellPxW, dy = r * cellPxH;
        ctx.fillRect(dx, dy, cellPxW, cellPxH);
        if (actx) {
          var styleRow = edge ? 2 : seeds[idx] < 0.06 ? 1 : 0;
          var glyphIdx = hash(seeds[idx], beat) % glyphCount;
          ctx.drawImage(
            atlas,
            glyphIdx * cellPxW, styleRow * cellPxH, cellPxW, cellPxH,
            dx, dy, cellPxW, cellPxH
          );
        }
      };

      var start = performance.now(), hidden = false, lastDraw = 0, lastBeat = -1;
      function draw(now) {
        if (destroyed) { cancelAnimationFrame(exitFrame); return; }
        var t = now - start;
        if (t >= 1100) {
          ctx.clearRect(0, 0, canvasW, canvasH);
          return;
        }
        // Cap canvas redraws to ~120fps so 240Hz displays stay silky without excess GPU work
        if (lastDraw && (now - lastDraw) < 8.0) {
          exitFrame = requestAnimationFrame(draw);
          return;
        }
        lastDraw = now;

        var beat = Math.floor(t / 70);
        var beatChanged = beat !== lastBeat;

        // Hide underlying splash stage at t >= 305ms (100% covered since encodeAt<=300 & clearAt>=320,
        // and strictly between beat flips at 280ms and 350ms so teardown never collides with a full beat redraw).
        if (t >= 305 && !hidden && !beatChanged) {
          root.querySelectorAll('.rl-door, .rl-seam, .rl-stage').forEach(function (el) { el.style.opacity = '0'; });
          hidden = true;
        } else if (t >= 316 && !hidden) {
          root.querySelectorAll('.rl-door, .rl-seam, .rl-stage').forEach(function (el) { el.style.opacity = '0'; });
          hidden = true;
        }

        ctx.globalAlpha = 1;
        ctx.fillStyle = bg;

        if (beatChanged) {
          lastBeat = beat;
          // Beat frame (once every 70ms): clear newly finished cells, then repaint active cells with new glyphs.
          for (var r = 0; r < rows; r++) {
            var y = r * cellPxH;
            var rowOff = r * cols;
            var runStart = -1;
            for (var c = 0; c <= cols; c++) {
              var idx = rowOff + c;
              var active = false;
              if (c < cols) {
                var st = cellState[idx];
                if (st !== 2) {
                  if (t >= clearAt[idx]) {
                    if (st === 1) ctx.clearRect(c * cellPxW, y, cellPxW, cellPxH);
                    cellState[idx] = 2;
                  } else if (t >= encodeAt[idx]) {
                    cellState[idx] = 1;
                    cellEdge[idx] = (clearAt[idx] - t < 60) ? 1 : 0;
                    active = true;
                  }
                }
              }
              if (active && runStart < 0) {
                runStart = c;
              } else if (!active && runStart >= 0) {
                ctx.fillRect(runStart * cellPxW, y, (c - runStart) * cellPxW, cellPxH);
                runStart = -1;
              }
            }
          }
          if (actx) {
            for (var r2 = 0; r2 < rows; r2++) {
              var dy = r2 * cellPxH;
              var rowOff2 = r2 * cols;
              for (var c2 = 0; c2 < cols; c2++) {
                var idx2 = rowOff2 + c2;
                if (cellState[idx2] !== 1) continue;
                var styleRow = cellEdge[idx2] ? 2 : seeds[idx2] < 0.06 ? 1 : 0;
                var glyphIdx = hash(seeds[idx2], beat) % glyphCount;
                ctx.drawImage(
                  atlas,
                  glyphIdx * cellPxW, styleRow * cellPxH, cellPxW, cellPxH,
                  c2 * cellPxW, dy, cellPxW, cellPxH
                );
              }
            }
          }
        } else {
          // Incremental inter-beat frame (~88% of frames): only touch cells that just encoded,
          // entered the 60ms hot-edge window, or just cleared -> <0.3ms GPU cost.
          for (var r3 = 0; r3 < rows; r3++) {
            var rowOff3 = r3 * cols;
            var dy3 = r3 * cellPxH;
            for (var c3 = 0; c3 < cols; c3++) {
              var idx3 = rowOff3 + c3;
              var st3 = cellState[idx3];
              if (st3 === 2) continue;
              if (st3 === 0) {
                if (t >= encodeAt[idx3]) {
                  if (t >= clearAt[idx3]) {
                    cellState[idx3] = 2;
                  } else {
                    cellState[idx3] = 1;
                    var e3 = (clearAt[idx3] - t < 60) ? 1 : 0;
                    cellEdge[idx3] = e3;
                    drawSingleCell(idx3, c3, r3, beat, e3);
                  }
                }
              } else if (t >= clearAt[idx3]) {
                cellState[idx3] = 2;
                ctx.clearRect(c3 * cellPxW, dy3, cellPxW, cellPxH);
              } else if (!cellEdge[idx3] && (clearAt[idx3] - t < 60)) {
                cellEdge[idx3] = 1;
                drawSingleCell(idx3, c3, r3, beat, 1);
              }
            }
          }
        }
        exitFrame = requestAnimationFrame(draw);
      }
      exitFrame = requestAnimationFrame(draw);
    }

    function glitchExit() {
      var stage = $('.rl-stage');
      var sliceCount = 6;
      var weights = Array.from({ length: sliceCount }, function () { return Math.random(); });
      var total = weights.reduce(function (s, w) { return s + w; }, 0) || 1;
      var slices = [], top = 0;
      var vh = Math.max(1, innerHeight);
      var baseClone = stage.cloneNode(true);
      baseClone.removeAttribute('id');
      baseClone.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
      // Remove blank cloned canvas inside template; we copy only each slice's band below
      var tplField = baseClone.querySelector('.rl-field');
      if (tplField && bakedFieldCanvas) {
        tplField.textContent = '';
      }

      var frag = doc.createDocumentFragment();
      weights.forEach(function (w, i) {
        var bottom = i === sliceCount - 1 ? vh : Math.round(top + vh * (0.07 + 0.58 * w / total));
        var h = Math.max(1, bottom - top);
        var slice = doc.createElement('div');
        slice.className = 'rl-slice';
        slice.style.top = top + 'px';
        slice.style.height = h + 'px';
        slice.style.backgroundPosition = '11px ' + (11 - top) + 'px';
        slice.style.willChange = 'transform, opacity';

        var inner = doc.createElement('div');
        inner.className = 'rl-slice-inner';
        inner.style.transform = 'translateY(' + (-top) + 'px)';
        var stageCopy = i === sliceCount - 1 ? baseClone : baseClone.cloneNode(true);

        // Preserve baked diagonal slat background inside each slice without 7x full-screen allocation
        if (bakedFieldCanvas) {
          var fieldHost = stageCopy.querySelector('.rl-field');
          if (fieldHost) {
            var bw = bakedFieldCanvas.width;
            var bh = bakedFieldCanvas.height;
            var sy = Math.floor((top / vh) * bh);
            var sh = Math.max(1, Math.min(bh - sy, Math.ceil((h / vh) * bh)));
            var bandCanvas = doc.createElement('canvas');
            bandCanvas.width = bw;
            bandCanvas.height = sh;
            bandCanvas.style.cssText = 'position:absolute;left:0;width:100%;top:' + top + 'px;height:' + h + 'px;display:block;';
            var bctx = bandCanvas.getContext('2d');
            if (bctx) bctx.drawImage(bakedFieldCanvas, 0, sy, bw, sh, 0, 0, bw, sh);
            fieldHost.appendChild(bandCanvas);
          }
        }

        inner.appendChild(stageCopy);
        slice.appendChild(inner);
        frag.appendChild(slice);
        slices.push(slice);
        top = bottom;
      });
      root.appendChild(frag);
      root.querySelectorAll(':scope > .rl-stage, :scope > .rl-door, :scope > .rl-seam').forEach(function (el) { el.style.opacity = '0'; });

      var offset = function (lo, hi) { return (lo + Math.random() * (hi - lo)) * (Math.random() < 0.5 ? -1 : 1); };
      [0, 90, 180].forEach(function (time) {
        later(function () { slices.forEach(function (s) { s.style.transform = 'translate3d(' + offset(8, 48).toFixed(1) + 'px,0,0)'; }); }, time);
      });
      later(function () {
        slices.forEach(function (s) { s.style.transform = 'translate3d(0,0,0)'; });
        var first = Math.floor(Math.random() * slices.length);
        var second = (first + 1 + Math.floor(Math.random() * (slices.length - 1))) % slices.length;
        [first, second].forEach(function (i) { slices[i].style.transform = 'translate3d(' + offset(6, 14).toFixed(1) + 'px,0,0)'; });
      }, 270);
      slices.forEach(function (s) {
        var time = 360 + Math.random() * 340;
        later(function () { s.style.opacity = '0'; }, time);
        later(function () { s.style.opacity = '1'; }, time + 40);
        later(function () { s.style.opacity = '0'; }, time + 80);
      });
    }

    function irisExit() {
      var emblemEl = $('.rl-emblem');
      var r = emblemEl && emblemEl.getBoundingClientRect();
      var cx = r && r.width && r.height ? r.left + r.width / 2 : innerWidth / 2;
      var cy = r && r.width && r.height ? r.top + r.height / 2 : innerHeight / 2;
      var d = Math.max.apply(null, [[0, 0], [innerWidth, 0], [0, innerHeight], [innerWidth, innerHeight]].map(function (pt) {
        return Math.hypot(pt[0] - cx, pt[1] - cy);
      }));
      root.style.setProperty('--rl-cx', cx + 'px');
      root.style.setProperty('--rl-cy', cy + 'px');
      root.style.setProperty('--rl-iris-max', String((d / 0.866) / 100 + 0.3));
      if (r && r.width) {
        root.style.setProperty('--rl-gl-left', Math.max(0, r.left - 16) + 'px');
        root.style.setProperty('--rl-gl-up', Math.max(0, r.top - 16) + 'px');
        root.style.setProperty('--rl-gl-down', Math.max(0, innerHeight - r.bottom - 16) + 'px');
      }
      var hex = function (cls, delay, withGlow) {
        var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', cls);
        svg.setAttribute('viewBox', '-100 -100 200 200');
        if (delay) svg.style.animationDelay = delay + 'ms';
        if (withGlow) {
          var glow = doc.createElementNS('http://www.w3.org/2000/svg', 'polygon');
          glow.setAttribute('class', 'rl-iris-glow');
          glow.setAttribute('points', '0,-100 86.6,-50 86.6,50 0,100 -86.6,50 -86.6,-50');
          svg.append(glow);
        }
        var polygon = doc.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        polygon.setAttribute('points', '0,-100 86.6,-50 86.6,50 0,100 -86.6,50 -86.6,-50');
        svg.append(polygon);
        root.append(svg);
      };
      var spot = doc.createElement('i');
      spot.className = 'rl-iris-spot';
      $('.rl-stage').append(spot);
      for (var i = 0; i < 3; i++) hex('rl-iris-ping', i * 90, false);
      hex('rl-iris-ring', 0, true);
      hex('rl-iris-ring rl-iris-ring--b', 0, false);
    }

    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') leave();
    }
    if (C.allowSkip !== false) {
      root.addEventListener('pointerdown', leave);
      window.addEventListener('keydown', onKey, true);
    }

    function beginTimeline() {
      if (started || leaving || destroyed) return;
      started = true;
      waitingForHostStart = false;
      t0 = performance.now();
      if (typeof H.onStart === 'function') {
        var onStart = H.onStart; H.onStart = null;
        try { onStart(); } catch (_) {}
      }
      root.classList.add('is-playing');
      tick();
      if (!reduced) later(startScramble, 600 * speed);
      var beforeLeaveLeadMs = (exitName === 'glitch' || exitName === 'fade') ? 120 : 60;
      if (exitAt > 200) later(notifyBeforeLeave, Math.max(0, exitAt - beforeLeaveLeadMs));
      later(tryScheduledLeave, exitAt);
      later(destroy, exitAt + (H.waitForHostReady ? maxHostWaitMs : 0) + exitMs + 2500);
      timers.push(setInterval(renderClock, 1000));
    }

    function runStabilizeAndBegin() {
      if (started || leaving || destroyed) return;
      if (H.startupStabilize && !reduced) {
        // Confirm the shared gpu-process is calm (3 consecutive <= 22ms frames)
        // before starting the 4.5s timeline.
        var waitStart = performance.now();
        var prevTs = waitStart;
        var smoothStreak = 0;
        var minWarmupMs = H.waitForHostStart
          ? (Number(H.postHostMinWarmupMs) >= 0 ? Number(H.postHostMinWarmupMs) : 0)
          : (Number(H.startupMinWarmupMs) > 0 ? Number(H.startupMinWarmupMs) : 140);
        var maxWaitMs = H.waitForHostStart
          ? (Number(H.postHostStabilizeMaxMs) > 0 ? Number(H.postHostStabilizeMaxMs) : 120)
          : (Number(H.startupStabilizeMaxMs) > 0 ? Number(H.startupStabilizeMaxMs) : 750);
        var requiredStreak = H.waitForHostStart ? 1 : 3;
        var stabilize = function (ts) {
          if (started || leaving || destroyed) return;
          var dt = ts - prevTs;
          prevTs = ts;
          var elapsed = ts - waitStart;
          if (elapsed >= minWarmupMs && dt > 0 && dt <= 22) {
            smoothStreak += 1;
          } else if (dt > 22) {
            smoothStreak = 0;
          }
          if (smoothStreak >= requiredStreak || elapsed >= maxWaitMs) {
            beginTimeline();
          } else {
            frame = requestAnimationFrame(stabilize);
          }
        };
        frame = requestAnimationFrame(stabilize);
        later(beginTimeline, maxWaitMs + 50);
        return;
      }
      if (!H.deferUntilSmooth || reduced) {
        requestAnimationFrame(function () {
          if (started || leaving || destroyed) return;
          requestAnimationFrame(beginTimeline);
        });
        later(beginTimeline, 120);
        return;
      }
      // Wait for 2 consecutive smooth animation frames (<= 45ms) so initial bundle
      // hydration long-tasks finish before revealing & starting the 4.5s timeline.
      var waitStart2 = performance.now();
      var prevTs2 = waitStart2;
      var smoothStreak2 = 0;
      var probe = function (ts) {
        if (started || leaving || destroyed) return;
        var dt = ts - prevTs2;
        prevTs2 = ts;
        if (dt > 0 && dt <= 45) {
          smoothStreak2 += 1;
        } else {
          smoothStreak2 = 0;
        }
        if (smoothStreak2 >= 2 || (ts - waitStart2) >= 1000) {
          beginTimeline();
        } else {
          frame = requestAnimationFrame(probe);
        }
      };
      frame = requestAnimationFrame(probe);
      later(beginTimeline, 1050);
    }

    function setHostStartReady() {
      if (hostStartReady) return;
      hostStartReady = true;
      if (waitingForHostStart && !started && !leaving && !destroyed) {
        waitingForHostStart = false;
        runStabilizeAndBegin();
      }
    }

    function start() {
      if (started || leaving || destroyed) return;
      preloadNeededImages(function () {
        if (started || leaving || destroyed) return;
        prepareDecodeExit();
        if (H.waitForHostStart && !hostStartReady && !reduced) {
          waitingForHostStart = true;
          later(function () {
            if (waitingForHostStart && !started && !leaving && !destroyed) {
              waitingForHostStart = false;
              hostStartReady = true;
              runStabilizeAndBegin();
            }
          }, maxHostStartWaitMs);
          return;
        }
        runStabilizeAndBegin();
      });
    }

    start();
    activeInstance = {
      root: root,
      skip: leave,
      dispose: destroy,
      setHostReady: setHostReady,
      setHostStartReady: setHostStartReady,
    };
    return activeInstance;
  }

  window.__AGY_SPLASH_RHINE__ = { mount: mount };
})();
