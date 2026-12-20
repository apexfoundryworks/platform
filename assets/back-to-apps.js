/* "‹ Apex apps" bar: takes people back to the homepage app folder.
   It shows only when the app was opened from the folder (the folder sets
   apexFromFolder in sessionStorage when an icon is tapped), so people who open
   MJ Finder or BoltForge from their own Home Screen icon never see it.
   Mahjong loads this file; BoltForge inlines it (rebuild BoltForge after changing it). */
(function () {
  'use strict';
  if (!/^https?:$/.test(location.protocol)) return; // e.g. the BoltForge Mac app
  try { if (sessionStorage.getItem('apexFromFolder') !== '1') return; } catch (e) { return; }

  function mount() {
    if (document.querySelector('.apex-back')) return;
    var style = document.createElement('style');
    // A slim bar above the app, in the page flow, so it never covers the app's own title or buttons
    style.textContent =
      '.apex-back{position:relative;z-index:2147483000;flex:none;display:flex;align-items:center;gap:4px;box-sizing:border-box;width:100%;min-height:36px;' +
      'padding:calc(env(safe-area-inset-top,0px) + 6px) 14px 6px calc(env(safe-area-inset-left,0px) + 10px);' +
      'background:#0b1f3a;color:#fff;font:600 14px/1 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;text-decoration:none;' +
      '-webkit-tap-highlight-color:transparent}' +
      '.apex-back span{font-size:22px;line-height:14px;margin-top:-3px}' +
      '.apex-back:active{opacity:.7}' +
      '.apex-back:focus-visible{outline:2px solid #4fa8d8;outline-offset:-2px}' +
      '@media print{.apex-back{display:none}}';
    document.head.appendChild(style);
    var a = document.createElement('a');
    a.className = 'apex-back';
    a.href = '/?view=app';
    a.setAttribute('aria-label', 'Back to Apex apps');
    a.innerHTML = '<span aria-hidden="true">‹</span>Apex apps';
    document.body.insertBefore(a, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
