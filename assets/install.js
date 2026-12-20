/* 📲 Add to Home Screen button, shared by the site and its apps.
 *
 * Use: a script tag with src="/assets/install.js" defer and these data attributes
 * (no closing script tag in this comment: BoltForge inlines this file):
 *   data-target  where the button goes (appended to every match, e.g. "header, #help")
 *   data-name    app name used in the guide
 *   data-icon    icon shown in the guide
 * BoltForge inlines this file when it is built (boltforge/web/build.py), so rebuild BoltForge after changing it.
 *
 * Apple doesn't let a page add itself on iPhone or iPad, so there the button opens a short guide with an
 * arrow pointing at the right Safari button. Chrome and Edge (Android, Mac, Windows) install in one tap
 * through beforeinstallprompt. The button stays hidden once the app is installed and in browsers that can't install.
 */
(function () {
  'use strict';
  var script = document.currentScript || {};
  var data = script.dataset || {};
  var NAME = data.name || document.title;
  var ICON = data.icon || '';

  if (!/^https?:$/.test(location.protocol)) return; // e.g. the BoltForge Mac app
  var mm = function (q) { return window.matchMedia && matchMedia(q).matches; };
  function installed() {
    return navigator.standalone === true || mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') ||
      mm('(display-mode: minimal-ui)') || mm('(display-mode: window-controls-overlay)');
  }
  if (installed()) return;

  var ua = navigator.userAgent;
  var touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  var isIPad = /iPad/.test(ua) || touchMac;
  var isIPhone = /iPhone|iPod/.test(ua);
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Snapchat|Line\/|GSA\/|Twitter|MicroMessenger|DuckDuckGo/.test(ua);
  var otherIOSBrowser = /CriOS|EdgiOS|FxiOS|OPiOS|OPT\/|YaBrowser|Brave/.test(ua);
  var safariVer = (ua.match(/Version\/(\d+)/) || [])[1];
  safariVer = safariVer ? +safariVer : 0;
  var isSafari = !!safariVer && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|FxiOS|Firefox|OPR|OPiOS|SamsungBrowser/.test(ua);

  // Which guide fits this browser (null = no guide; Chromium browsers may still get one-tap install below).
  var guide = null;
  if ((isIPhone || isIPad) && !inApp) {
    if (isSafari) {
      if (isIPad) guide = safariVer >= 26 ? 'ipad26' : 'ipad';
      else guide = safariVer >= 26 ? 'iphone26' : 'iphone';
    } else if (/CriOS|EdgiOS/.test(ua)) {
      guide = 'ioschrome';
    }
  } else if (/Macintosh/.test(ua) && !touchMac && isSafari && safariVer >= 17) {
    guide = 'mac';
  }
  if (otherIOSBrowser && guide !== 'ioschrome') guide = null;

  var deferred = null;
  var btns = [];
  var desktop = guide === 'mac' || !/Android|iPhone|iPad|iPod/.test(ua) && !touchMac;
  function show(on) { btns.forEach(function (b) { b.hidden = !on; }); }

  var css = [
    '.a2hs-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border:1px solid rgba(255,255,255,.35);border-radius:999px;background:rgba(255,255,255,.1);color:inherit;font:inherit;font-size:.88rem;font-weight:700;line-height:1.1;cursor:pointer;white-space:nowrap}',
    '.a2hs-btn:hover,.a2hs-btn:focus-visible{background:rgba(255,255,255,.2);border-color:#fff}',
    '.a2hs-btn[hidden]{display:none}',
    '.a2hs-back{position:fixed;inset:0;z-index:2147483000;background:rgba(5,14,28,.55);display:flex;justify-content:center;padding:16px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}',
    '.a2hs-back.top{align-items:flex-start;padding-top:max(16px,env(safe-area-inset-top))}',
    '.a2hs-back.bottom{align-items:flex-end;padding-bottom:max(16px,env(safe-area-inset-bottom))}',
    '.a2hs-card{position:relative;width:100%;max-width:380px;max-height:calc(100% - 96px);overflow:auto;background:#fff;color:#172536;border-radius:20px;padding:20px 20px 16px;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:left}',
    '.a2hs-head{display:flex;align-items:center;gap:12px;margin:0 30px 12px 0}',
    '.a2hs-head img{width:48px;height:48px;border-radius:11px;flex:none}',
    '.a2hs-head h2{margin:0;font-size:1.08rem;line-height:1.25;color:#0b1f3a}',
    '.a2hs-x{position:absolute;top:10px;right:10px;width:32px;height:32px;border:0;border-radius:50%;background:#eef2f6;color:#172536;font-size:20px;line-height:1;cursor:pointer}',
    '.a2hs-card ol{margin:0;padding:0;list-style:none;counter-reset:s}',
    '.a2hs-card li{counter-increment:s;display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #e6ebf0;font-size:.98rem;line-height:1.35}',
    '.a2hs-card li:first-child{border-top:0}',
    '.a2hs-card li::before{content:counter(s);flex:none;width:24px;height:24px;border-radius:50%;background:#0b1f3a;color:#fff;font-size:.8rem;font-weight:800;display:grid;place-items:center}',
    '.a2hs-ic{display:inline-grid;place-items:center;flex:none;width:30px;height:30px;border-radius:8px;background:#eef2f6;color:#007aff}',
    '.a2hs-ic svg{width:20px;height:20px}',
    '.a2hs-tog{display:inline-block;flex:none;width:34px;height:20px;border-radius:10px;background:#34c759;position:relative;margin:0 5px 0 -4px}',
    '.a2hs-tog::after{content:"";position:absolute;top:2px;right:2px;width:16px;height:16px;border-radius:50%;background:#fff}',
    '.a2hs-note{margin:10px 0 0;color:#627184;font-size:.85rem;line-height:1.4}',
    '.a2hs-ok{display:block;width:100%;margin-top:14px;padding:11px;border:0;border-radius:12px;background:#0b1f3a;color:#fff;font:inherit;font-weight:700;cursor:pointer}',
    '.a2hs-arrow{position:fixed;z-index:2147483001;width:56px;height:56px;color:#ffd23f;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5));pointer-events:none}',
    '.a2hs-arrow.down{bottom:max(6px,env(safe-area-inset-bottom));animation:a2hs-down 1s ease-in-out infinite}',
    '.a2hs-arrow.up{top:max(6px,env(safe-area-inset-top));animation:a2hs-up 1s ease-in-out infinite}',
    '@keyframes a2hs-down{50%{transform:translateY(10px)}}',
    '@keyframes a2hs-up{50%{transform:translateY(-10px)}}',
    '@media (prefers-reduced-motion:reduce){.a2hs-arrow{animation:none}}',
    '@media (prefers-color-scheme:dark){.a2hs-card{background:#1c2029;color:#e8ebf2}.a2hs-head h2{color:#fff}.a2hs-card li{border-color:#2b3140}.a2hs-ic,.a2hs-x{background:#2b3140;color:#4da3ff}.a2hs-x{color:#e8ebf2}.a2hs-note{color:#9aa3b5}.a2hs-card li::before{background:#4fa8d8;color:#0b1f3a}.a2hs-ok{background:#4fa8d8;color:#0b1f3a}}'
  ].join('');

  var SVG = {
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/></svg>',
    add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
    viewmore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>',
    dock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="15" width="18" height="5" rx="2"/><rect x="6" y="9" width="5" height="5" rx="1.2"/><rect x="13" y="9" width="5" height="5" rx="1.2"/></svg>',
    arrowDown: '<svg viewBox="0 0 48 48" fill="currentColor" stroke="#0b1f3a" stroke-width="2" stroke-linejoin="round"><path d="M17 4h14v22h9L24 44 8 26h9z"/></svg>',
    arrowUp: '<svg viewBox="0 0 48 48" fill="currentColor" stroke="#0b1f3a" stroke-width="2" stroke-linejoin="round"><path d="M17 44h14V22h9L24 4 8 22h9z"/></svg>'
  };
  var ic = function (k) { return '<span class="a2hs-ic">' + SVG[k] + '</span>'; };
  var ADD = ic('add') + '<span>Tap <b>Add to Home Screen</b></span>';
  var WEBAPP = '<span class="a2hs-tog" aria-hidden="true"></span><span>Leave <b>Open as Web App</b> on, then tap <b>Add</b></span>';

  // Steps and where the arrow points for each guide. arrow: [direction, horizontal position]
  var GUIDES = {
    iphone26: { arrow: ['down', 'right:10px'], steps: [
      ic('more') + '<span>Tap <b>⋯</b> at the bottom right</span>',
      ic('share') + '<span>Tap <b>Share</b></span>',
      ic('viewmore') + '<span>Tap <b>View More</b></span>',
      ADD, WEBAPP] },
    iphone: { arrow: ['down', 'left:calc(50% - 28px)'], steps: [
      ic('share') + '<span>Tap <b>Share</b> at the bottom of the screen</span>',
      ic('add') + '<span>Scroll down and tap <b>Add to Home Screen</b></span>',
      ic('add') + '<span>Tap <b>Add</b> at the top right</span>'] },
    ipad26: { arrow: ['up', 'right:max(84px,7vw)'], steps: [
      ic('share') + '<span>Tap <b>Share</b> at the top right</span>',
      ADD, WEBAPP] },
    ipad: { arrow: ['up', 'right:max(84px,7vw)'], steps: [
      ic('share') + '<span>Tap <b>Share</b> at the top right</span>',
      ADD,
      ic('add') + '<span>Tap <b>Add</b></span>'] },
    ioschrome: { arrow: ['up', 'right:12px'], steps: [
      ic('share') + '<span>Tap <b>Share</b> in the address bar</span>',
      ADD,
      ic('add') + '<span>Tap <b>Add</b></span>'], note: 'If you don\'t see it, open this page in Safari.' },
    mac: { arrow: ['up', 'right:max(120px,12vw)'], steps: [
      ic('share') + '<span>Click <b>Share</b> in the Safari toolbar (or open the <b>File</b> menu)</span>',
      ic('dock') + '<span>Choose <b>Add to Dock</b></span>',
      ic('add') + '<span>Click <b>Add</b></span>'], note: 'It opens in its own window, like any other Mac app.' }
  };

  var sheet = null, lastFocus = null;
  function close() {
    if (!sheet) return;
    sheet.forEach(function (n) { n.remove(); });
    sheet = null;
    document.removeEventListener('keydown', onKey);
    if (lastFocus) lastFocus.focus();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function open() {
    var g = GUIDES[guide];
    if (!g) return;
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'a2hs-back ' + (g.arrow[0] === 'down' ? 'top' : 'bottom');
    back.innerHTML = '<div class="a2hs-card" role="dialog" aria-modal="true" aria-labelledby="a2hs-title">' +
      '<button type="button" class="a2hs-x" aria-label="Close">×</button>' +
      '<div class="a2hs-head">' + (ICON ? '<img src="' + ICON + '" alt="">' : '') +
      '<h2 id="a2hs-title">' + (guide === 'mac' ? 'Add ' + NAME + ' to your Dock' : 'Add ' + NAME + ' to your Home Screen') + '</h2></div>' +
      '<ol>' + g.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' +
      (g.note ? '<p class="a2hs-note">' + g.note + '</p>' : '') +
      '<button type="button" class="a2hs-ok">Got it</button></div>';
    var arrow = document.createElement('div');
    arrow.className = 'a2hs-arrow ' + g.arrow[0];
    arrow.setAttribute('aria-hidden', 'true');
    arrow.setAttribute('style', g.arrow[1]);
    arrow.innerHTML = g.arrow[0] === 'down' ? SVG.arrowDown : SVG.arrowUp;
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.closest('.a2hs-x,.a2hs-ok')) close();
    });
    document.body.appendChild(back);
    document.body.appendChild(arrow);
    sheet = [back, arrow];
    document.addEventListener('keydown', onKey);
    back.querySelector('.a2hs-ok').focus();
  }

  function onClick() {
    if (deferred) {
      var p = deferred;
      deferred = null;
      p.prompt();
      p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') show(false); });
    } else {
      open();
    }
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    show(true);
  });
  window.addEventListener('appinstalled', function () { deferred = null; show(false); close(); });
  if (window.matchMedia) {
    var dm = matchMedia('(display-mode: standalone)');
    if (dm.addEventListener) dm.addEventListener('change', function () { if (installed()) { show(false); close(); } });
  }

  function mount() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    var targets = data.target ? document.querySelectorAll(data.target) : [];
    Array.prototype.forEach.call(targets, function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'a2hs-btn';
      b.hidden = !(guide || deferred);
      b.innerHTML = '<span aria-hidden="true">📲</span> ' + (guide === 'mac' ? 'Add to Dock' : desktop ? 'Install app' : 'Add to Home Screen');
      b.addEventListener('click', onClick);
      t.appendChild(b);
      btns.push(b);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  // For testing: ?a2hs=iphone26|iphone|ipad26|ipad|ioschrome|mac opens that guide.
  var forced = (location.search.match(/[?&]a2hs=(\w+)/) || [])[1];
  if (forced && GUIDES[forced]) {
    guide = forced;
    var go = function () { show(true); open(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go);
  }
})();
