/* App view for the homepage: an iPhone-style folder with every app in it.
   Which view shows is decided by a small script in the <head> of index.html:
   the folder when the site is opened from the Home Screen on iPhone or iPad,
   the website everywhere else, unless the person picked a view with the
   "Switch to ..." links (saved on this device).

   On this device it also keeps:
   - apexFolderOrder: the icon order, after touch and hold, then drag
   - apexSeenVersions: the app versions last opened, for the blue "new version" dot

   For testing: ?view=app or ?view=site shows that view once, ?dots=1 shows every dot. */
(function () {
  'use strict';
  var root = document.documentElement;
  var KEY_VIEW = 'apexView', KEY_ORDER = 'apexFolderOrder', KEY_SEEN = 'apexSeenVersions';
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }

  // "Switch to app view" / "Switch to website view"
  document.addEventListener('click', function (e) {
    var link = closest(e.target, '[data-view]');
    if (!link) return;
    e.preventDefault();
    var view = link.getAttribute('data-view');
    save(KEY_VIEW, view);
    root.classList.toggle('app-view', view === 'app');
    if (/[?&]view=/.test(location.search) && history.replaceState) history.replaceState(null, '', location.pathname);
    window.scrollTo(0, 0);
  });

  var folder = document.getElementById('app-folder');
  if (!folder) return;
  var grid = folder.querySelector('.af-grid');
  var done = folder.querySelector('.af-done');
  var hint = folder.querySelector('.af-hint');
  function cells() { return Array.prototype.slice.call(grid.children); }
  function idOf(li) { return li.querySelector('.af-app').getAttribute('data-id'); }

  // Saved order: saved icons first, in their order, then any app added since
  (function () {
    var saved;
    try { saved = JSON.parse(load(KEY_ORDER) || '[]'); } catch (e) { saved = []; }
    if (!saved.length) return;
    cells().map(function (li) {
      var i = saved.indexOf(idOf(li));
      return { li: li, rank: i < 0 ? 1e3 : i };
    }).sort(function (a, b) { return a.rank - b.rank; })
      .forEach(function (c) { grid.appendChild(c.li); });
  })();
  function saveOrder() { save(KEY_ORDER, JSON.stringify(cells().map(idOf))); }

  // New-version dots. The first visit only remembers the versions, so nothing is "new" yet.
  var seen;
  try { seen = JSON.parse(load(KEY_SEEN) || 'null'); } catch (e) { seen = null; }
  var versioned = Array.prototype.slice.call(folder.querySelectorAll('.af-app[data-version]'));
  var firstVisit = !seen;
  if (firstVisit) seen = {};
  var forceDots = /[?&]dots=1/.test(location.search);
  versioned.forEach(function (a) {
    var id = a.getAttribute('data-id'), v = a.getAttribute('data-version');
    if (firstVisit) seen[id] = v;
    else if (seen[id] !== v || forceDots) {
      a.classList.add('is-new');
      a.setAttribute('aria-label', a.textContent.trim() + ', new version');
    }
  });
  if (firstVisit) save(KEY_SEEN, JSON.stringify(seen));
  if (forceDots && firstVisit) versioned.forEach(function (a) { a.classList.add('is-new'); });
  function markSeen(a) {
    if (!a.hasAttribute('data-version')) return;
    seen[a.getAttribute('data-id')] = a.getAttribute('data-version');
    save(KEY_SEEN, JSON.stringify(seen));
  }

  // Tap spring, touch and hold to edit, drag to reorder
  var HOLD_MS = 500, SLOP = 10;
  var editing = false, hold = null, drag = null, pressed = null, skipClick = false;
  var lastX = 0, lastY = 0, startX = 0, startY = 0;

  function unpress() { if (pressed) { pressed.classList.remove('pressed'); pressed = null; } }
  function setEditing(on) {
    editing = on;
    folder.classList.toggle('editing', on);
    done.hidden = !on;
    if (hint) hint.hidden = !on;
  }

  grid.addEventListener('pointerdown', function (e) {
    var a = closest(e.target, '.af-app');
    if (!a || e.button > 0) return;
    lastX = startX = e.clientX; lastY = startY = e.clientY;
    if (editing) { beginDrag(a); return; }
    pressed = a;
    a.classList.add('pressed');
    clearTimeout(hold);
    hold = setTimeout(function () {
      hold = null;
      unpress();
      setEditing(true);
      skipClick = true;
      beginDrag(a);
      if (navigator.vibrate) navigator.vibrate(10);
    }, HOLD_MS);
  });

  document.addEventListener('pointermove', function (e) {
    lastX = e.clientX; lastY = e.clientY;
    if (hold && Math.abs(lastX - startX) + Math.abs(lastY - startY) > SLOP) {
      clearTimeout(hold); hold = null; unpress();
    }
    if (drag) moveDrag();
  });
  function release() {
    clearTimeout(hold); hold = null;
    unpress();
    if (drag) endDrag();
  }
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  // Keep the page still while an icon is dragged (iOS Safari)
  document.addEventListener('touchmove', function (e) { if (drag) e.preventDefault(); }, { passive: false });
  // a mouse drag on a link would otherwise start the browser's own link drag
  folder.addEventListener('dragstart', function (e) { e.preventDefault(); });
  folder.addEventListener('contextmenu', function (e) { if (closest(e.target, '.af-app')) e.preventDefault(); });

  grid.addEventListener('click', function (e) {
    var a = closest(e.target, '.af-app');
    if (!a) return;
    if (editing || skipClick) { e.preventDefault(); skipClick = false; return; }
    markSeen(a);
    // lets Mahjong and BoltForge show the "‹ Apex apps" bar back to this folder (assets/back-to-apps.js)
    try { sessionStorage.setItem('apexFromFolder', '1'); } catch (err) { /* private mode */ }
  });
  done.addEventListener('click', function () { setEditing(false); });
  folder.addEventListener('click', function (e) {
    // tapping outside the icons ends editing, as on iOS
    if (editing && !closest(e.target, '.af-app') && !closest(e.target, '.af-done')) setEditing(false);
  });
  document.addEventListener('keydown', function (e) { if (editing && e.key === 'Escape') setEditing(false); });

  function beginDrag(a) {
    var gr = grid.getBoundingClientRect(), li = a.parentNode;
    drag = {
      a: a, li: li, moved: false,
      gx: lastX - (gr.left + li.offsetLeft),
      gy: lastY - (gr.top + li.offsetTop)
    };
    a.style.transition = 'none';
    a.classList.add('dragging');
  }
  function moveDrag() {
    var gr = grid.getBoundingClientRect();
    var px = lastX - gr.left, py = lastY - gr.top;
    // hit-test by layout position, so icons still sliding into place don't swap back
    var over = cells().filter(function (li) {
      return li !== drag.li && px >= li.offsetLeft && px < li.offsetLeft + li.offsetWidth &&
        py >= li.offsetTop && py < li.offsetTop + li.offsetHeight;
    })[0];
    if (over) {
      flip(function () {
        var list = cells();
        grid.insertBefore(drag.li, list.indexOf(drag.li) < list.indexOf(over) ? over.nextSibling : over);
      });
      drag.moved = true;
    }
    drag.a.style.transform = 'translate(' + (px - drag.gx - drag.li.offsetLeft) + 'px,' + (py - drag.gy - drag.li.offsetTop) + 'px)';
  }
  function endDrag() {
    var a = drag.a, moved = drag.moved;
    drag = null;
    a.classList.remove('dragging');
    a.style.transition = 'transform .3s cubic-bezier(.2, .9, .3, 1.15)';
    a.style.transform = '';
    setTimeout(function () { a.style.transition = ''; }, 320);
    if (moved) saveOrder();
  }
  // Slide the other icons to their new places
  function flip(change) {
    var others = cells().filter(function (li) { return li !== drag.li; });
    var before = others.map(function (li) { return li.getBoundingClientRect(); });
    change();
    others.forEach(function (li, i) {
      var after = li.getBoundingClientRect();
      var dx = before[i].left - after.left, dy = before[i].top - after.top;
      if (!dx && !dy) return;
      li.style.transition = 'none';
      li.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      void li.offsetWidth;
      li.style.transition = 'transform .3s cubic-bezier(.2, .8, .2, 1)';
      li.style.transform = '';
    });
  }
})();
