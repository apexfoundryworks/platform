'use strict';
// BoltForge web UI: controls, WebGL preview, plate, export. Uses BF from core.js.
(() => {
  const { Plate } = BF;

  // ------------------------------------------------------------ tiny DOM helper
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in (attrs || {})) {
      const v = attrs[k];
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
    return e;
  }

  // ------------------------------------------------------------ WebGL viewer
  const VS = `attribute vec3 aPos; attribute vec3 aNorm; uniform mat4 uMVP; uniform mat3 uRot; varying vec3 vN;
    void main(){ vN = uRot * aNorm; gl_Position = uMVP * vec4(aPos,1.0); }`;
  const FS = `precision mediump float; varying vec3 vN; uniform vec3 uColor; uniform float uFlat;
    void main(){
      vec3 n = normalize(vN);
      float d1 = max(dot(n, normalize(vec3(0.35,0.55,0.85))),0.0);
      float d2 = max(dot(n, normalize(vec3(-0.7,-0.2,0.4))),0.0);
      float amb = 0.30 + 0.12*n.y;
      float l = uFlat > 0.5 ? 1.0 : (amb + 0.62*d1 + 0.22*d2);
      gl_FragColor = vec4(uColor * l, 1.0);
    }`;
  const m4 = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
    lookAt(e, c, up) {
      const z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x), o = new Float32Array(16);
      o[0] = x[0]; o[4] = x[1]; o[8] = x[2]; o[1] = y[0]; o[5] = y[1]; o[9] = y[2]; o[2] = z[0]; o[6] = z[1]; o[10] = z[2];
      o[12] = -dot(x, e); o[13] = -dot(y, e); o[14] = -dot(z, e); o[15] = 1; return { m: o, rot: new Float32Array([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]) };
    },
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  function toBuffer(mesh, flip, zOverride) {
    const t = mesh.idx, v = mesh.v, n = t.length / 3, out = new Float32Array(n * 18);
    let zmax = 0; if (flip) { const b = mesh.bounds(); zmax = zOverride != null ? zOverride : (b ? b.max[2] : 0); }
    let o = 0;
    for (let i = 0; i < n; i++) {
      const p = [];
      for (let k = 0; k < 3; k++) { const j = 3 * t[3 * i + k]; p.push(flip ? [v[j], -v[j + 1], zmax - v[j + 2]] : [v[j], v[j + 1], v[j + 2]]); }
      let nx = 0, ny = 0, nz = 0;
      const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2], wx = p[2][0] - p[0][0], wy = p[2][1] - p[0][1], wz = p[2][2] - p[0][2];
      nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { out[o++] = p[k][0]; out[o++] = p[k][1]; out[o++] = p[k][2]; out[o++] = nx; out[o++] = ny; out[o++] = nz; }
    }
    return { data: out, count: n * 3 };
  }
  function bufBounds(items) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const it of items) { const d = it.buf.data; for (let i = 0; i < d.length; i += 6) for (let k = 0; k < 3; k++) { if (d[i + k] < lo[k]) lo[k] = d[i + k]; if (d[i + k] > hi[k]) hi[k] = d[i + k]; } }
    return lo[0] === Infinity ? { lo: [-10, -10, 0], hi: [10, 10, 10] } : { lo, hi };
  }

  class Viewer {
    constructor(canvas, interactive, keepBuffer) {
      this.canvas = canvas; this.az = -0.9; this.el = 0.5; this.dist = 60; this.target = [0, 0, 0]; this.items = []; this.interactive = interactive;
      const gl = this.gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: !!keepBuffer, alpha: true });
      if (!gl) { this.dead = true; if (interactive) { const m = document.getElementById('nogl'); if (m) m.hidden = false; } return; }
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const p = this.prog = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
      this.loc = { pos: gl.getAttribLocation(p, 'aPos'), norm: gl.getAttribLocation(p, 'aNorm'), mvp: gl.getUniformLocation(p, 'uMVP'), rot: gl.getUniformLocation(p, 'uRot'), color: gl.getUniformLocation(p, 'uColor'), flat: gl.getUniformLocation(p, 'uFlat') };
      gl.enable(gl.DEPTH_TEST);
      if (interactive) this.bind();
    }
    bind() {
      const c = this.canvas, ptrs = new Map(); let last = null;
      c.addEventListener('contextmenu', e => e.preventDefault());
      const mid = () => { const p = [...ptrs.values()]; return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 }; };
      const panBy = (dx, dy) => {
        const k = this.dist * 0.0016, ca = Math.cos(this.az), sa = Math.sin(this.az), ce = Math.cos(this.el), se = Math.sin(this.el);
        const r = [-sa, ca, 0], u = [-se * ca, -se * sa, ce];
        for (let i = 0; i < 3; i++) this.target[i] += -dx * k * r[i] + dy * k * u[i];
      };
      const clampDist = () => { this.dist = Math.max(this.rad * 0.4, Math.min(this.rad * 12, this.dist)); };
      c.addEventListener('pointerdown', e => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 || e.button === 1 }); c.setPointerCapture(e.pointerId);
        last = ptrs.size === 2 ? mid() : null;
      });
      const up = e => { ptrs.delete(e.pointerId); last = ptrs.size === 2 ? mid() : null; };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('pointermove', e => {
        const p = ptrs.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
        if (ptrs.size >= 2) {
          const m = mid(); if (last) { this.dist /= m.d / last.d; clampDist(); panBy(m.x - last.x, m.y - last.y); } last = m;
        } else if (p.pan) panBy(dx, dy);
        else { this.az -= dx * 0.008; this.el = Math.max(-1.5, Math.min(1.5, this.el + dy * 0.008)); }
        this.draw();
      });
      c.addEventListener('wheel', e => { e.preventDefault(); this.dist *= Math.exp(e.deltaY * 0.0012); clampDist(); this.draw(); }, { passive: false });
      new ResizeObserver(() => this.draw()).observe(c);
    }
    setItems(items, refit) {
      if (this.dead) return;
      const gl = this.gl;
      for (const it of this.items) if (it.vbo && !items.includes(it)) gl.deleteBuffer(it.vbo);
      for (const it of items) if (!it.vbo) { it.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, it.vbo); gl.bufferData(gl.ARRAY_BUFFER, it.buf.data, gl.STATIC_DRAW); }
      this.items = items;
      if (refit) this.fit();
      this.draw();
    }
    fit() {
      const b = bufBounds(this.items.filter(i => !i.bed));
      this.target = [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2];
      this.rad = Math.max(1, Math.hypot(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) / 2);
      this.dist = this.rad * 3.6;
    }
    draw() {
      if (this.dead) return;
      const c = this.canvas, gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2);
      let w, hh;
      if (this.interactive) { w = Math.max(1, Math.round(c.clientWidth * dpr)); hh = Math.max(1, Math.round(c.clientHeight * dpr)); if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } }
      else { w = c.width; hh = c.height; }
      gl.viewport(0, 0, w, hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!this.items.length) return;
      const t = this.target, d = this.dist, e = [t[0] + d * Math.cos(this.el) * Math.cos(this.az), t[1] + d * Math.cos(this.el) * Math.sin(this.az), t[2] + d * Math.sin(this.el)];
      const view = m4.lookAt(e, t, [0, 0, 1]), proj = m4.persp(0.6, w / hh, Math.max(0.1, d * 0.02), d * 40 + 1000), mvp = m4.mul(proj, view.m);
      gl.useProgram(this.prog); gl.uniformMatrix4fv(this.loc.mvp, false, mvp); gl.uniformMatrix3fv(this.loc.rot, false, view.rot);
      gl.enableVertexAttribArray(this.loc.pos); gl.enableVertexAttribArray(this.loc.norm);
      for (const it of this.items) {
        gl.bindBuffer(gl.ARRAY_BUFFER, it.vbo);
        gl.vertexAttribPointer(this.loc.pos, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(this.loc.norm, 3, gl.FLOAT, false, 24, 12);
        gl.uniform3fv(this.loc.color, it.color); gl.uniform1f(this.loc.flat, it.flat ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, it.buf.count);
      }
    }
  }
  const hexToRgb = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0xC7CCD6; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  function bedItem(x0, y0, x1, y1, color) {
    const m = new BF.Mesh(); const a = m.addVertex(x0, y0, -0.05), b = m.addVertex(x1, y0, -0.05), c = m.addVertex(x1, y1, -0.05), d = m.addVertex(x0, y1, -0.05);
    m.addTriangle(a, b, c); m.addTriangle(a, c, d);
    return { buf: toBuffer(m, false), color, bed: true, flat: true };
  }

  // ------------------------------------------------------------ state
  const S = {
    mode: 'part', system: 'Metric', sizeName: 'M8', fine: false, partialThread: false, color: '#C7CCD6',
    cfg: BF.defaultConfig(), plate: [], plateSettings: Plate.defaults(), printOrient: false, showNut: false, inches: false, material: 'PLA+', plateBuild: null, shells: null, stats: '', warn: [],
  };
  const sizeList = () => S.system === 'Imperial' ? BF.imperial : BF.metric;
  const entry = () => (S.system !== 'Custom' && sizeList().find(e => e.name === S.sizeName)) || BF.nearestMetric(S.cfg.diameter);
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  // Each material remembers its own clearances, and its thread profile when the box is ticked. Values equal to the suggested ones are not stored,
  // so a later change to the suggestion still reaches people who never tuned it.
  function savedMaterials() { try { const o = JSON.parse(LS.get('bf.materials') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function rememberMaterial(patch) {
    const all = savedMaterials(), mine = Object.assign({}, all[S.material], patch), std = BF.MATERIALS[S.material];
    for (const k of ['clearance', 'pinClearance']) if (mine[k] === std[k]) delete mine[k];
    if (!mine.profile) delete mine.profile;
    if (Object.keys(mine).length) all[S.material] = mine; else delete all[S.material];
    LS.set('bf.materials', JSON.stringify(all));
  }
  const inRange = (v, hi) => typeof v === 'number' && v >= 0 && v <= hi;
  function applyMaterial(c) {
    const std = BF.MATERIALS[S.material], mine = savedMaterials()[S.material] || {};
    c.clearance = inRange(mine.clearance, 1) ? mine.clearance : std.clearance;
    c.pinClearance = inRange(mine.pinClearance, 0.5) ? mine.pinClearance : std.pinClearance;
    if (Object.values(BF.PROFILE).includes(mine.profile)) c.profile = mine.profile;
  }
  function pickMaterial(m) {
    const before = savedMaterials()[S.material] || {};
    if (before.profile && S.cfg.profile === before.profile) S.cfg.profile = BF.PROFILE.iso;
    S.material = m; LS.set('bf.material', m); applyMaterial(S.cfg); renderControls(); schedule();
  }
  function loadSaved() {
    const m = LS.get('bf.material'); if (m && BF.MATERIALS[m]) S.material = m;
    if (LS.get('bf.materials') === null) { // up to 4.8 there was one value for all materials; 0.45 and 0.55 were PLA+ suggestions, not tuned values
      const c = parseFloat(LS.get('bf.clearance')), pc = parseFloat(LS.get('bf.pinClearance')), patch = {};
      if (inRange(c, 1) && !(S.material === 'PLA+' && (c === 0.45 || c === 0.55))) patch.clearance = c;
      if (inRange(pc, 0.5)) patch.pinClearance = pc;
      rememberMaterial(patch);
    }
    applyMaterial(S.cfg);
  }
  function resetAll() {
    S.cfg = BF.defaultConfig(); loadSaved(); S.system = 'Metric'; S.sizeName = 'M8'; S.fine = false; S.partialThread = false;
    BF.applyStandard(S.cfg, entry(), false); S.loaded = null; S.modified = false; S.skipDirty = true; renderControls(); schedule();
  }
  loadSaved(); BF.applyStandard(S.cfg, entry(), false);

  // ------------------------------------------------------------ controls
  const ctl = document.getElementById('controls');
  function field(label, key, o = {}) {
    const obj = o.obj || S.cfg, step = o.step || 'any', inch = S.inches && (o.unit == null || o.unit === 'mm'), k = inch ? 25.4 : 1, dp = inch ? 100000 : 10000;
    const input = h('input', { type: 'number', step, value: String(Math.round(obj[key] / k * dp) / dp), inputmode: 'decimal' });
    input.addEventListener('input', () => {
      const v = parseFloat(input.value); if (!isFinite(v)) return;
      obj[key] = o.int ? Math.round(v) : v * k; if (o.onChange) o.onChange(v * k); schedule();
    });
    return h('label', { class: 'field' }, h('span', null, label), input, o.unit !== '' ? h('em', null, inch ? 'in' : (o.unit == null ? 'mm' : o.unit)) : null);
  }
  function check(label, get, set) {
    const i = h('input', { type: 'checkbox' }); i.checked = !!get();
    i.addEventListener('change', () => { set(i.checked); schedule(); });
    return h('label', { class: 'check' }, i, h('span', null, label));
  }
  function select(label, options, get, set) {
    const s = h('select', null, options.map(o => h('option', { value: o.value ?? o }, o.label ?? o)));
    s.value = get(); s.addEventListener('change', () => { set(s.value); });
    return h('label', { class: 'field' }, h('span', null, label), s);
  }
  function seg(options, get, set) {
    return h('div', { class: 'seg' }, options.map(o => h('button', { type: 'button', class: get() === o.value ? 'on' : '', 'aria-pressed': String(get() === o.value), onclick: () => { set(o.value); } }, o.label)));
  }
  function group(title, ...kids) { return h('section', { class: 'group' }, h('h3', null, title), ...kids); }
  const note = t => h('p', { class: 'note' }, t);

  const thumbs = {};
  function cardGrid(kind, names, current, pick) {
    return h('div', { class: 'cards' }, names.map(n => {
      const cv = h('canvas', { width: 96, height: 96, 'aria-hidden': 'true' });
      const t = thumbs[kind + n]; if (t) cv.getContext('2d').drawImage(t, 0, 0, 96, 96);
      cv.dataset.key = kind + n;
      return h('button', { type: 'button', class: 'card' + (current === n ? ' on' : ''), 'aria-pressed': String(current === n), onclick: () => pick(n) }, cv, h('span', null, n));
    }));
  }

  function sizeGroup() {
    const c = S.cfg, kids = [];
    kids.push(select('Standard', ['Metric', 'Imperial', 'Custom'], () => S.system, v => {
      S.system = v; if (v === 'Metric') S.sizeName = 'M8'; if (v === 'Imperial') S.sizeName = '1/4"';
      if (v !== 'Custom') BF.applyStandard(c, entry(), S.fine);
      afterStructure();
    }));
    if (S.system !== 'Custom') {
      kids.push(select('Size', sizeList().map(e => e.name), () => S.sizeName, v => { S.sizeName = v; BF.applyStandard(c, entry(), S.fine); if (!S.partialThread) c.threadLength = c.length; afterStructure(); }));
      kids.push(check(S.system === 'Imperial' ? 'Fine pitch (UNF)' : 'Fine pitch', () => S.fine, v => { S.fine = v; BF.applyStandard(c, entry(), v); if (!S.partialThread) c.threadLength = c.length; renderControls(); }));
    }
    const toCustom = () => { if (S.system !== 'Custom') { S.system = 'Custom'; renderControls(); } };
    if (S.system !== 'Custom') {
      const dl = h('datalist', { id: 'sizeList' }, sizeList().map(e => h('option', { value: e.name })));
      const find = h('input', { type: 'search', list: 'sizeList', placeholder: 'e.g. M10', autocomplete: 'off' });
      find.addEventListener('change', () => {
        const q = find.value.trim().toLowerCase().replace(/\s+/g, '').replace(/[”″]/g, '"'), list = sizeList();
        const hit = list.find(e => e.name.toLowerCase().replace(/\s+/g, '') === q) || list.find(e => e.name.toLowerCase().replace(/["\s]/g, '') === q.replace(/"/g, '')) || list.find(e => e.name.toLowerCase().replace(/\s+/g, '') === 'm' + q);
        if (hit) { S.sizeName = hit.name; BF.applyStandard(c, entry(), S.fine); if (!S.partialThread) c.threadLength = c.length; afterStructure(); } else find.setCustomValidity('No such size');
      });
      kids.push(h('label', { class: 'field' }, h('span', null, 'Find size'), find, dl));
    }
    kids.push(field('Diameter', 'diameter', { onChange: toCustom }));
    kids.push(field('Pitch', 'pitch', { onChange: toCustom }));
    kids.push(check('Left-hand thread', () => c.leftHand, v => c.leftHand = v));
    kids.push(select('Thread profile', Object.values(BF.PROFILE), () => c.profile, v => { c.profile = v; if ((savedMaterials()[S.material] || {}).profile) rememberMaterial({ profile: v }); schedule(); }));
    const out = [group('Thread', ...kids)];
    if (c.kind !== 'Washer') {
      const mineNote = note(''), mineReset = h('button', { type: 'button', class: 'wide', onclick: () => {
        const mine = savedMaterials()[S.material] || {}; if (mine.profile && c.profile === mine.profile) c.profile = BF.PROFILE.iso;
        rememberMaterial({ clearance: BF.MATERIALS[S.material].clearance, pinClearance: BF.MATERIALS[S.material].pinClearance, profile: null }); applyMaterial(c); renderControls(); schedule();
      } }, `Back to the suggested ${S.material} values`);
      const showMine = () => {
        const mine = savedMaterials()[S.material], std = BF.MATERIALS[S.material];
        const usual = mine && inRange(mine.clearance, 1) ? mine.clearance : std.clearance;
        mineNote.textContent = c.clearance !== usual ? `This part came with its own clearance. Your usual ${S.material} value is ${usual.toFixed(2)} mm.` : mine ? `Using your own ${S.material} values. Suggested nut clearance: ${std.clearance.toFixed(2)} mm.` : `Using the suggested ${S.material} values. Change them and they are remembered for ${S.material} on this device.`;
        mineReset.hidden = !mine;
      };
      showMine();
      out.push(group('Fit (your printer)',
        select('Material', Object.keys(BF.MATERIALS), () => S.material, pickMaterial),
        field('Nut clearance (radial)', 'clearance', { onChange: v => { if (inRange(v, 1)) { rememberMaterial({ clearance: v }); showMine(); } } }),
        check(`Remember the thread profile for ${S.material}`, () => !!(savedMaterials()[S.material] || {}).profile, v => { rememberMaterial({ profile: v ? c.profile : null }); S.skipDirty = true; showMine(); }),
        mineNote, mineReset,
        select('Test range', BF.FIT_STARTS.map(f => { const v = BF.fitClearances(f); return { value: String(f), label: `${v[0].toFixed(2)} to ${v[6].toFixed(2)}` }; }), () => String(S.fitFrom ?? BF.fitStartFor(c.clearance)), v => { S.fitFrom = parseFloat(v); }),
        h('button', { type: 'button', class: 'wide', onclick: addFitTest }, 'Add clearance test print to plate'),
        note('Prints a short bolt and a strip of 7 nuts, each marked with its clearance (55 means 0.55 mm). Find the nut that spins on smoothly without wobble, then type its value above.')));
    }
    return out;
  }
  function addFitTest() {
    const items = BF.fitTestItems(S.cfg, S.fitFrom, S.plateSettings.width - S.plateSettings.gap);
    const others = S.plate.filter(i => !/^(Fit test|Nut c=)/.test(i.label));
    if (others.reduce((a, i) => a + i.count, 0) + items.length > Plate.maxParts) { alert('The plate needs room for 2 parts. Remove some parts first.'); return; }
    S.plate = others.concat(items);
    S.mode = 'plate'; viewer.plateMode = undefined; renderControls(); schedule();
  }
  function afterStructure() { renderControls(); schedule(); }

  function boltControls() {
    const c = S.cfg, out = [];
    out.push(group('Head', cardGrid('head', BF.HEADS, c.head, n => { c.head = n; BF.applyHeadDefaults(c, entry()); afterStructure(); })));
    if (c.head !== 'Eye ring') out.push(group('Print mode',
      !c.splitBolt ? seg([{ value: 'Upright', label: 'Upright (head down)' }, { value: 'Flat', label: 'Flat (on its side)' }], () => c.printMode, v => { c.printMode = v; afterStructure(); }) : null,
      !c.splitBolt && c.printMode === 'Flat' ? [field('Flat cut depth', 'flatCut'), note('A flat is cut along the whole bolt, head included, so it lies on the plate. Only material is removed, so the nut still threads on. A deeper cut gives a wider flat and fewer overhangs, but a thinner core.')] : null,
      check('Split bolt (2 halves + 2 pins)', () => c.splitBolt, v => { c.splitBolt = v; if (v) c.profile = BF.PROFILE.rounded; renderControls(); }),
      c.splitBolt ? [field('Pin Ø (0 = automatic)', 'pinDiameter'), field('Pin clearance (per side)', 'pinClearance', { onChange: v => { if (inRange(v, 0.5)) rememberMaterial({ pinClearance: v }); } }),
        note('The bolt is cut lengthwise through the axis into two halves that print with the cut face on the bed, plus two loose dowel pins that join them. No drive recess or center hole is possible, because the pins take that place. The thread profile is set to rounded; change it above if you like. Needs roughly M5 or larger for pin holes.')] : null));
    const rod = c.head === 'Threaded rod' || c.head === 'Set screw';
    out.push(group('Bolt dimensions',
      !rod ? [field(c.head === 'Hex' ? 'Head across flats' : c.head === 'Wing' ? 'Wing span' : c.head === 'Eye ring' ? 'Ring outer diameter' : c.head === 'Square head' ? 'Head size (square)' : c.head === 'T-bolt' ? 'Head length' : 'Head diameter', 'headDiameter'), field(c.head === 'Eye ring' ? 'Ring tube thickness' : 'Head height', 'headHeight')] : null,
      c.head === 'T-bolt' ? [field('Head width', 'headWidth'), note('A rectangular head for T-slot rails. The width must be smaller than the slot opening, the length wider.')] : null,
      c.head === 'Hex' ? [check('Washer face under the head', () => c.washerFace, v => c.washerFace = v)] : null,
      c.head === 'Hex' ? [check('High-detail corners (bigger file)', () => c.smoothHex, v => c.smoothHex = v)] : null,
      c.head === 'Eye ring' ? note('An eye bolt prints flat on its side. The ring is a separate overlapping shape and the slicer merges it with the shank. Split bolt, drive and center hole are not available.') : null,
      c.head === 'Knurled thumb' ? [field('Knurl teeth', 'knurlCount', { int: true, unit: '' }), field('Knurl depth', 'knurlDepth')] : null,
      c.head === 'Wing' ? field('Wing thickness', 'wingThickness') : null,
      c.head === 'Carriage' ? field('Square neck height', 'neckHeight') : null,
      field(rod ? 'Length' : 'Length (under head)', 'length', { onChange: () => { if (!S.partialThread) c.threadLength = c.length; } }),
      check('Partial thread', () => S.partialThread, v => { S.partialThread = v; c.threadLength = v ? Math.max(c.pitch * 3, c.length / 2) : c.length; renderControls(); }),
      S.partialThread ? [field('Thread length (from tip)', 'threadLength'), check('Smooth thread runout', () => c.threadRunout, v => c.threadRunout = v)] : null,
      !c.splitBolt ? field('Tip taper (radius, 0 = none)', 'taper') : null,
      !c.splitBolt ? field('Center hole Ø (0 = solid)', 'holeDiameter') : null));
    if (!c.splitBolt && c.printMode === 'Upright') out.push(group('Preview', check('Show a matching nut on the bolt', () => S.showNut, v => S.showNut = v)));
    out.push(group('Copy settings', h('button', { type: 'button', class: 'wide', onclick: () => convertKind('Nut') }, 'Make the matching nut'), note('Switches to a hex nut with the same size, thread and clearance. The bolt settings are kept, so you can switch back.')));
    if (BF.supportsDrive(c.head) && !c.splitBolt) {
      out.push(group('Drive',
        select('Drive', BF.DRIVES, () => c.drive, v => { c.drive = v; BF.applyDriveDefaults(c); afterStructure(); }),
        c.drive !== 'None' ? [field(BF.driveSizeLabel(c.drive), 'driveSize'), field('Drive depth', 'driveDepth'),
          c.drive === 'Slot' ? note('Slots are blind: they stop 0.6 mm short of the edge, so the head stays in one piece.') : null,
          note('The drive faces the print bed, so it prints cleanly with no supports. Defaults scale from the ISO hex key size; type any size.')] : null));
    }
    return out;
  }
  function nutControls() {
    const c = S.cfg, out = [];
    out.push(group('Nut style', cardGrid('nut', BF.NUTS, c.nut, n => { c.nut = n; BF.applyNutDefaults(c, entry()); afterStructure(); })));
    const dims = [field(BF.nutSizeLabel(c.nut), 'nutAF'), field('Height', 'nutHeight')];
    if (c.nut === 'Flange') dims.push(field('Flange diameter', 'nutFlangeD'), field('Flange thickness', 'nutFlangeT'));
    if (c.nut === 'Wing') dims.push(field('Wing thickness', 'nutWingThickness'));
    if (c.nut === 'Knurled thumb') dims.push(field('Knurl teeth', 'nutKnurlCount', { int: true, unit: '' }), field('Knurl depth', 'nutKnurlDepth'));
    if (c.nut === 'Star knob') dims.push(field('Star points', 'nutStarPoints', { int: true, unit: '' }), field('Notch depth', 'nutStarDepth'));
    if (BF.nutHasFlats(c.nut)) dims.push(check('Chamfer the corners', () => c.nutChamfer, v => c.nutChamfer = v), check('Flat bottom (no chamfer on the bed side)', () => c.flatBottom, v => c.flatBottom = v));
    out.push(group('Nut dimensions', ...dims));
    out.push(group('Copy settings', h('button', { type: 'button', class: 'wide', onclick: () => convertKind('Bolt') }, 'Make the matching bolt'), note('Switches back to a bolt with the same size and thread. Your earlier bolt settings are still there.')));
    return out;
  }
  function convertKind(k) {
    const c = S.cfg;
    if (k === 'Nut') { c.kind = 'Nut'; if (!BF.NUTS.includes(c.nut)) c.nut = 'Hex'; BF.applyNutDefaults(c, entry()); }
    else c.kind = 'Bolt';
    afterStructure();
  }
  function standoffControls() {
    const c = S.cfg, ff = c.standoffStyle === 'Female-Female';
    return [group('Standoff or coupling',
      select('Style', [{ value: 'Male-Female', label: 'Standoff: thread hole + stud' }, { value: 'Female-Female', label: 'Coupling: thread through' }], () => c.standoffStyle, v => { c.standoffStyle = v; afterStructure(); }),
      select('Body', ['Hex', 'Round'], () => c.standoffBody, v => { c.standoffBody = v; schedule(); }),
      field(c.standoffBody === 'Hex' ? 'Across flats' : 'Body diameter', 'standoffAF'), field('Body length', 'standoffLength'),
      ff ? null : [field('Stud length', 'standoffStud'), field('Thread hole depth (0 = automatic)', 'standoffBore')],
      check('High-detail corners (bigger file)', () => c.smoothHex, v => c.smoothHex = v),
      note(ff ? 'A long nut that joins two bolts or rods end to end. The thread runs through the whole body.' : 'Prints with the threaded hole on the bed and the stud pointing up, with no supports. The stud screws into another part; the hole takes a bolt of the same size.'))];
  }
  const tipRows = tips => tips.map(([k, v]) => h('div', { class: 'tip' }, h('b', null, k), h('span', null, v)));
  function hintsGroup() {
    const kids = [h('summary', null, 'Print tips')];
    const s = S.cfg.kind === 'Bolt' ? BF.strength(S.cfg, S.material) : null;
    if (s) kids.push(h('p', { class: 'note' }, 'Strength: ' + s.text + '. A rough guide only, not a rating.'));
    kids.push(h('div', { class: 'tips' }, tipRows(BF.printTips([S.cfg], S.material))), check('Show these tips after each download', () => LS.get('bf.tips') !== '0', v => { LS.set('bf.tips', v ? '1' : '0'); S.skipDirty = true; }));
    for (const x of BF.slicerHints(S.cfg)) kids.push(h('p', { class: 'note' }, x));
    return h('details', { class: 'group hints' }, ...kids);
  }
  function washerControls() {
    const c = S.cfg;
    return [group('Washer',
      select('Shape', ['Round', 'Square'], () => c.washerShape, v => { c.washerShape = v; schedule(); }),
      select('Size', ['Small', 'Normal', 'Large', 'Custom'], () => c.washerSize, v => { c.washerSize = v; BF.applyWasher(c); afterStructure(); }),
      field('Inner diameter', 'washerInner', { onChange: () => { c.washerSize = 'Custom'; } }), field(c.washerShape === 'Square' ? 'Outer size (side)' : 'Outer diameter', 'washerOuter', { onChange: () => { c.washerSize = 'Custom'; } }),
      field('Thickness', 'washerThickness', { onChange: () => { c.washerSize = 'Custom'; } }), field('Edge chamfer', 'washerChamfer'),
      note('The washer inner size follows the bolt diameter from the Thread section; pick Custom to type your own.'))];
  }
  function addSet() {
    const items = BF.setItems(S.cfg);
    if (plateCount() + items.length > Plate.maxParts) { alert('The plate needs room for 3 parts. Remove some parts first.'); return; }
    for (const it of items) S.plate.push(it);
    S.mode = 'plate'; viewer.plateMode = undefined; renderControls(); schedule();
  }
  function partState() { return { cfg: JSON.parse(JSON.stringify(S.cfg)), system: S.system, sizeName: S.sizeName, fine: S.fine, partialThread: S.partialThread, color: S.color, material: S.material }; }
  function setColor(hex) { if (!/^#[0-9a-f]{6}$/i.test(hex)) return; S.color = hex.toUpperCase(); document.getElementById('colorPick').value = document.getElementById('colorHex').value = S.color; }
  function favList() { try { return JSON.parse(LS.get('bf.favs') || '[]'); } catch (e) { return []; } }
  function favSave(list) { LS.set('bf.favs', JSON.stringify(list)); }
  function favoritesGroup() {
    const list = favList(), name = h('input', { type: 'text', placeholder: 'Favorite name', maxlength: 40 });
    return group('Favorites',
      h('div', { class: 'row' }, name, h('button', { type: 'button', onclick: () => {
        const n = name.value.trim() || BF.suggestedFileName(S.cfg); const l = favList().filter(f => f.name !== n);
        S.loaded = n; S.modified = false; l.push(Object.assign({ name: n }, partState())); favSave(l); renderControls();
      } }, 'Save')),
      list.map((f, i) => h('div', { class: 'item' }, h('b', null, f.name), h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => {
          S.cfg = Object.assign(BF.defaultConfig(), JSON.parse(JSON.stringify(f.cfg))); S.system = f.system; S.sizeName = f.sizeName; S.fine = f.fine; S.partialThread = f.partialThread; if (BF.MATERIALS[f.material]) S.material = f.material; if (f.color) setColor(f.color); S.refit = true; S.loaded = f.name; S.modified = false; S.skipDirty = true; renderControls(); schedule();
        } }, 'Load'), h('button', { type: 'button', onclick: () => copyLink(f) }, 'Copy link'), h('button', { type: 'button', onclick: () => { const l = favList(); l.splice(i, 1); favSave(l); renderControls(); } }, 'Delete')))),
      list.length ? null : note('Save the current part settings here. Favorites stay in this browser; use Copy link to share one.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => { download('BoltForge-favorites.json', JSON.stringify({ format: 'BoltForgeFavorites', favs: favList() }, null, 2), 'application/json'); } }, 'Export favorites'),
        h('span', { class: 'filebtn' }, h('button', { type: 'button' }, 'Import favorites'), h('input', { type: 'file', accept: '.json,application/json', onchange: async e => {
          const f = e.target.files[0]; e.target.value = ''; if (!f) return;
          try { const j = JSON.parse(await f.text()); if (j.format !== 'BoltForgeFavorites') throw 0; const l = favList(); for (const x of j.favs || []) { if (x && x.name && x.cfg) { const i = l.findIndex(y => y.name === x.name); if (i >= 0) l[i] = x; else l.push(x); } } favSave(l); renderControls(); } catch (err) { alert('This is not a BoltForge favorites file.'); }
        } }))),
      h('button', { type: 'button', class: 'wide', onclick: addSet }, 'Add bolt + nut + washer set to plate'),
      note('Quick set: uses the current size, standard nut and normal washer.'));
  }
  function plateCount() { return S.plate.reduce((a, i) => a + i.count, 0); }
  function plateControls() {
    const out = [];
    out.push(group(`Parts on the plate (${plateCount()} of ${Plate.maxParts})`,
      S.plate.length ? S.plate.map((it, idx) => h('div', { class: 'item' },
        h('b', null, it.label),
        h('div', { class: 'row' },
          h('button', { type: 'button', onclick: () => { if (it.count > 1) { it.count--; renderControls(); schedule(); } } }, '−'), h('span', { class: 'cnt' }, '× ' + it.count),
          h('button', { type: 'button', onclick: () => { if (plateCount() < Plate.maxParts) { it.count++; renderControls(); schedule(); } } }, '+'),
          it.config.kind === 'Fit coupon' ? null : h('button', { type: 'button', onclick: () => editItem(idx) }, 'Edit'), h('button', { type: 'button', onclick: () => { S.plate.splice(idx, 1); renderControls(); schedule(); } }, 'Remove')))) : note('Nothing here yet. Switch to Part, set up a part and press "Add to plate".')));
    if (S.plate.length) {
      const dens = BF.MATERIALS[S.material].density; let tot = 0;
      const rows = S.plate.map(it => { let v = 0; try { v = itemShells(it.config).reduce((a, s) => a + s.mesh.signedVolume(), 0) / 1000; } catch (e) {} const g = v * dens * it.count; tot += g; return h('div', { class: 'bom' }, h('span', null, `${it.label} × ${it.count}`), h('em', null, g.toFixed(1) + ' g')); });
      out.push(group('Bill of materials', ...rows, h('div', { class: 'bom tot' }, h('span', null, 'Total (' + S.material + ', solid)'), h('em', null, tot.toFixed(1) + ' g')),
        note('Weight is for 100% infill; real prints use less. Copies and each split half count separately.')));
    }
    out.push(group('Plate', field('Width', 'width', { obj: S.plateSettings }), field('Depth', 'depth', { obj: S.plateSettings }), field('Gap between parts', 'gap', { obj: S.plateSettings }),
      note('Parts are placed automatically in their print pose; long parts are turned to run along the plate.')));
    return out;
  }
  function renderControls() {
    const y = ctl.scrollTop; ctl.replaceChildren();
    if (S.mode === 'plate') ctl.append(...plateControls());
    else {
      ctl.append(h('div', { class: 'kind' }, seg(['Bolt', 'Nut', 'Washer', 'Standoff'].map(k => ({ value: k, label: k })), () => S.cfg.kind, v => { S.cfg.kind = v; afterStructure(); })));
      ctl.append(...sizeGroup());
      ctl.append(...(S.cfg.kind === 'Bolt' ? boltControls() : S.cfg.kind === 'Nut' ? nutControls() : S.cfg.kind === 'Standoff' ? standoffControls() : washerControls()));
      ctl.append(hintsGroup());
      ctl.append(favoritesGroup());
      ctl.append(h('div', { class: 'note ver' }, 'BoltForge v' + BF.VERSION + ' · what\'s new is in VERSIONS.md'));
    }
    ctl.scrollTop = y;
    for (const [id, m] of [['modePart', 'part'], ['modePlate', 'plate']]) { const b = document.getElementById(id); b.classList.toggle('on', S.mode === m); b.setAttribute('aria-pressed', String(S.mode === m)); }
    document.getElementById('addPlate').hidden = S.mode !== 'part';
    document.getElementById('addPlate').disabled = plateCount() >= Plate.maxParts;
    document.getElementById('orientWrap').hidden = S.mode !== 'part';
  }
  function editItem(idx) {
    const it = S.plate[idx]; S.cfg = Object.assign(BF.defaultConfig(), JSON.parse(JSON.stringify(it.config)));
    S.system = 'Custom'; S.partialThread = S.cfg.threadLength < S.cfg.length - 1e-9; S.plate.splice(idx, 1); S.mode = 'part'; renderControls(); schedule();
  }

  // ------------------------------------------------------------ generation + preview
  const viewer = new Viewer(document.getElementById('gl'), true);
  document.getElementById('ver').textContent = 'BoltForge v' + BF.VERSION;
  const statusEl = document.getElementById('status'), warnEl = document.getElementById('warn');
  let timer = 0, gen = 0;
  function schedule() { if (S.skipDirty) S.skipDirty = false; else S.modified = true; clearTimeout(timer); statusEl.textContent = 'Updating…'; timer = setTimeout(() => requestAnimationFrame(regenerate), 120); }
  function fileSize(bytes) { return bytes > 1e6 ? (bytes / 1e6).toFixed(1) + ' MB' : Math.round(bytes / 1e3) + ' kB'; }
  const cache = new Map();
  function shellsFor(cfg) { const k = JSON.stringify(cfg); let s = cache.get(k); if (!s) { s = BF.generateParts(cfg); cache.clear(); cache.set(k, s); } return s; }
  const itemCache = new Map();
  function itemShells(cfg) { const k = JSON.stringify(cfg); let s = itemCache.get(k); if (!s) { s = BF.generateParts(cfg); itemCache.set(k, s); if (itemCache.size > 24) itemCache.delete(itemCache.keys().next().value); } return s; }
  function threadSummary(c) {
    if (c.kind === 'Washer') return `Washer ${c.diameter} mm`;
    const pitch = +c.pitch.toFixed(3), hand = c.leftHand ? 'left-hand' : 'right-hand';
    let s = `M${+c.diameter.toFixed(2)} × ${pitch}`;
    if (S.system === 'Imperial') s = `${S.sizeName} (${c.diameter.toFixed(2)} mm × ${pitch})`;
    s += ' · ' + hand;
    if (c.kind === 'Bolt') s += ` · ${c.length} mm long, thread ${c.threadLength >= c.length ? 'full' : c.threadLength + ' mm'}`;
    if (c.kind === 'Standoff') s += ` · ${c.standoffStyle === 'Female-Female' ? 'coupling' : 'standoff'}, ${c.standoffBody.toLowerCase()} ${c.standoffAF} × ${c.standoffLength} mm`;
    return s;
  }
  // Rough numbers: filament is 1.75 mm. Print time = layers (0.2 mm) x (4 s + 2 s per part) + volume / 8 mm³/s. Varies a lot with slicer settings.
  function usage(volCm3, height, nParts) {
    const mm3 = volCm3 * 1000, metres = mm3 / 2.405 / 1000, mins = ((height / 0.2) * (4 + 2 * nParts) + mm3 / 8) / 60;
    const t = mins < 60 ? Math.max(1, Math.round(mins)) + ' min' : Math.floor(mins / 60) + ' h ' + Math.round(mins % 60) + ' min';
    return { metres: metres.toFixed(2), time: t };
  }
  function fitMark(ok, yes, no) { return { ok, text: (ok ? '✓ ' + yes : '✗ ' + no) }; }
  function dirtyText() { return S.loaded ? S.loaded + (S.modified ? ' ●' : '') : (S.modified ? 'Unsaved ●' : ''); }
  // Status bar: a labeled panel on wide screens (rows), a short summary with a Details toggle on phones.
  function renderStatus(d) {
    statusEl.textContent = '';
    const rows = document.getElementById('sbRows'), sum = document.getElementById('sbSum');
    rows.textContent = '';
    for (const [k, v] of d.rows) {
      const val = typeof v === 'string' ? v : h('span', { class: v.ok ? 'ok' : 'bad' }, v.text);
      rows.append(h('div', { class: 'sbrow' }, h('span', { class: 'sbk' }, k), h('span', { class: 'sbv' }, val)));
    }
    sum.textContent = '';
    sum.append(d.summary, ' ', h('span', { class: d.fit.ok ? 'ok' : 'bad' }, d.fit.ok ? '✓ fits plate' : '✗ too big'), d.dirty ? ' ' + d.dirty : '');
    sum.append(h('button', { type: 'button', class: 'sbtoggle', onclick: () => document.getElementById('hud').classList.toggle('open') }, 'Details'));
  }
  function clearStatus(msg) { statusEl.textContent = msg; document.getElementById('sbRows').textContent = ''; document.getElementById('sbSum').textContent = ''; }
  function regenerate() {
    const my = ++gen; const t0 = performance.now(); const color = hexToRgb(S.color);
    try {
      if (S.mode === 'plate') {
        if (!S.plate.length) { S.plateBuild = null; viewer.setItems([], false); clearStatus('The plate is empty.'); warnEl.textContent = ''; return; }
        const parts = [];
        for (const it of S.plate) { const shells = itemShells(it.config); for (let k = 0; k < it.count; k++) for (const s of shells) parts.push({ name: (it.count > 1 ? `${it.label} #${k + 1}` : it.label) + (shells.length > 1 ? ' ' + s.name : ''), mesh: s.mesh }); }
        const pb = S.plateBuild = Plate.build(parts, S.plateSettings);
        const items = pb.parts.map(p => ({ buf: toBuffer(p.mesh, false), color }));
        const ps = S.plateSettings; items.unshift(bedItem(0, 0, ps.width, ps.depth, [0.35, 0.37, 0.42].map(x => x * 0.7)));
        const first = !viewer.items.length || viewer.plateMode !== true; viewer.plateMode = true;
        viewer.setItems(items, first); if (first) { viewer.el = 1.0; viewer.fit(); viewer.target = [ps.width / 2, ps.depth / 2, 0]; viewer.rad = Math.hypot(ps.width, ps.depth) / 2; viewer.dist = viewer.rad * 3.2; viewer.draw(); }
        const tri = pb.parts.reduce((a, p) => a + p.mesh.triangleCount, 0);
        warnEl.textContent = pb.fits ? '' : 'Not everything fits on the plate. Remove parts or enlarge the plate.';
        let pv = 0; for (const p of pb.parts) pv += p.mesh.signedVolume() / 1000;
        const u = usage(pv, Math.max(...pb.parts.map(p => { const bz = p.mesh.bounds(); return bz.max[2] - bz.min[2]; })), pb.parts.length), g = (pv * BF.MATERIALS[S.material].density).toFixed(1);
        renderStatus({
          summary: `${S.plate.reduce((a2, it) => a2 + it.count, 0)} on plate · ${g} g · ≈ ${u.time}`, fit: { ok: pb.fits }, dirty: dirtyText(),
          rows: [['Plate', `${pb.parts.length} shells on a ${S.plateSettings.width} × ${S.plateSettings.depth} mm plate`],
            ['Print', `${S.material} · nut clearance ${S.cfg.clearance.toFixed(2)} · ${g} g · ${u.metres} m filament · ≈ ${u.time}`],
            ['Fit', fitMark(pb.fits, 'Everything fits on the plate', 'Not everything fits on the plate')],
            ['File', `${(tri / 1000).toFixed(0)}k triangles · built in ${(performance.now() - t0).toFixed(0)} ms`]].concat(dirtyText() ? [['State', dirtyText()]] : []),
        });
        return;
      }
      const c = BF.sanitized(S.cfg), shells = shellsFor(S.cfg), merged = BF.generate(S.cfg);
      S.shells = shells;
      const flipped = c.kind === 'Bolt' && c.printMode === 'Upright' && !c.splitBolt && !S.printOrient;
      const buf = toBuffer(merged, flipped), items = [{ buf, color }];
      if (S.showNut && c.kind === 'Bolt' && !c.splitBolt && c.printMode === 'Upright') {
        const sk = BF.boltSkeleton(c), p = sk.thread.pitch, avail = sk.total - sk.threadStart, nc = Object.assign(BF.defaultConfig(), c, { kind: 'Nut', nut: 'Hex' });
        const e = BF.nearestMetric(c.diameter); nc.nutAF = e.hexAF * c.diameter / e.d; nc.nutHeight = e.nutM * c.diameter / e.d;
        if (avail > nc.nutHeight + p) {
          const k = Math.floor((avail - nc.nutHeight) * 0.5 / p), zn = sk.threadStart + k * p, nm = BF.generate(nc).translated(0, 0, zn);
          const zmax = merged.bounds().max[2], nbuf = toBuffer(nm, true, zmax);
          items.push({ buf: nbuf, color: color.map(x => Math.min(1, x * 0.6 + 0.35)) });
        }
      }
      const b = bufBounds(items);
      if (S.printOrient || c.kind !== 'Bolt' || c.printMode === 'Flat' || c.splitBolt) {
        const pad = 6; items.unshift(bedItem(b.lo[0] - pad, b.lo[1] - pad, b.hi[0] + pad, b.hi[1] + pad, [0.3, 0.32, 0.37]));
      }
      const first = viewer.plateMode !== false || !viewer.items.length || S.refit; viewer.plateMode = false; S.refit = false;
      viewer.setItems(items, first); if (first) { viewer.el = 0.5; viewer.az = -0.9; viewer.fit(); viewer.draw(); }
      const bb = merged.bounds(), vol = merged.signedVolume() / 1000;
      warnEl.textContent = BF.warnings(S.cfg).join('\n');
      const dx = bb.max[0] - bb.min[0], dy = bb.max[1] - bb.min[1], dz = bb.max[2] - bb.min[2], ps2 = S.plateSettings;
      const okFit = (dx <= ps2.width && dy <= ps2.depth) || (dy <= ps2.width && dx <= ps2.depth);
      const u = usage(vol, dz, S.shells.length), g = (vol * BF.MATERIALS[S.material].density).toFixed(1);
      const nm = c.kind === 'Washer' ? `Washer ${c.diameter} mm` : `${S.system === 'Imperial' ? S.sizeName : 'M' + +c.diameter.toFixed(2)}${c.kind === 'Bolt' ? ' × ' + c.length : ''} ${c.kind === 'Standoff' ? (c.standoffStyle === 'Female-Female' ? 'coupling' : 'standoff') : c.kind.toLowerCase()}`;
      renderStatus({
        summary: `${nm} · ${g} g · ≈ ${u.time}`, fit: { ok: okFit }, dirty: dirtyText(),
        rows: [['Part', threadSummary(c)],
          ['Size', `${dx.toFixed(1)} × ${dy.toFixed(1)} × ${dz.toFixed(1)} mm · ${vol.toFixed(2)} cm³`],
          ['Print', `${S.material} · nut clearance ${c.clearance.toFixed(2)} · ${g} g · ${u.metres} m filament · ≈ ${u.time} (rough, solid)`],
          ...(c.kind === 'Bolt' ? [['Strength', 'rough: pull to break ≈ ' + Math.round(BF.strength(S.cfg, S.material).newtons) + ' N, keep under ' + Math.round(BF.strength(S.cfg, S.material).safe) + ' kg']] : []),
          ['Plate', fitMark(okFit, `Fits the ${ps2.width} × ${ps2.depth} plate`, `Too big for the ${ps2.width} × ${ps2.depth} plate`)],
          ['File', `STL ${fileSize(84 + 50 * merged.triangleCount)} · ${(merged.triangleCount / 1000).toFixed(0)}k triangles · built in ${(performance.now() - t0).toFixed(0)} ms`]].concat(dirtyText() ? [['State', dirtyText()]] : []),
      });
    } catch (err) { statusEl.textContent = 'Could not build this part: ' + err.message; console.error(err); }
  }

  // ------------------------------------------------------------ export / presets
  function download(name, data, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function exportParts() {
    if (S.mode === 'plate') { if (!S.plateBuild) return null; return { name: 'BoltForge-plate', parts: S.plateBuild.parts.map(p => ({ name: p.name, mesh: p.mesh })), merged: Plate.merged(S.plateBuild) }; }
    const shells = shellsFor(S.cfg); return { name: BF.suggestedFileName(S.cfg), parts: shells, merged: BF.generate(S.cfg) };
  }
  const exportTips = () => BF.printTips(S.mode === 'plate' ? S.plate.map(i => i.config) : [S.cfg], S.material);
  const tipCard = document.getElementById('tipCard'), closeTips = () => { tipCard.hidden = true; };
  function showTips() {
    if (LS.get('bf.tips') === '0') return;
    tipCard.replaceChildren(h('h3', null, 'Downloaded. Tips for printing it'), ...tipRows(exportTips()),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: closeTips }, 'Got it'),
        h('button', { type: 'button', onclick: () => { LS.set('bf.tips', '0'); closeTips(); renderControls(); } }, "Don't show again")));
    tipCard.hidden = false;
  }
  document.getElementById('expSTL').onclick = () => { const e = exportParts(); if (!e) return; download(e.name + '.stl', e.merged.binarySTL(), 'model/stl'); showTips(); };
  document.getElementById('exp3MF').onclick = () => { const e = exportParts(); if (!e) return; download(e.name + '.3mf', BF.threeMF(e.parts, S.color, { title: e.name, description: `${S.cfg.kind} ${S.sizeName} · ${S.material} · nut clearance ${S.cfg.clearance} mm · BoltForge ${BF.VERSION}. ${exportTips().map(([k, v]) => k + ': ' + v.replace(/\.$/, '')).join('. ')}.` }), 'model/3mf'); showTips(); };
  document.getElementById('addPlate').onclick = () => {
    if (plateCount() >= Plate.maxParts) return;
    S.plate.push({ config: JSON.parse(JSON.stringify(S.cfg)), count: 1, label: BF.suggestedFileName(S.cfg) });
    document.getElementById('toast').textContent = `Added to the plate (${plateCount()} of ${Plate.maxParts})`; setTimeout(() => document.getElementById('toast').textContent = '', 2500); renderControls();
  };
  document.getElementById('modePart').onclick = () => { S.mode = 'part'; viewer.plateMode = undefined; S.skipDirty = true; renderControls(); schedule(); };
  document.getElementById('modePlate').onclick = () => { S.mode = 'plate'; viewer.plateMode = undefined; S.skipDirty = true; renderControls(); schedule(); };
  document.getElementById('reset').onclick = () => { if (confirm('Reset everything to the defaults?')) { S.plate = []; S.plateSettings = Plate.defaults(); S.refit = true; resetAll(); } };
  const colorPick = document.getElementById('colorPick'), colorHex = document.getElementById('colorHex');
  colorPick.oninput = () => { S.color = colorPick.value.toUpperCase(); colorHex.value = S.color; S.skipDirty = true; schedule(); };
  colorHex.oninput = () => { const v = colorHex.value.trim(); if (/^#?[0-9a-fA-F]{6}$/.test(v)) { S.color = (v[0] === '#' ? v : '#' + v).toUpperCase(); colorPick.value = S.color; S.skipDirty = true; schedule(); } };
  document.getElementById('orient').onchange = e => { S.printOrient = e.target.checked; S.skipDirty = true; schedule(); };
  document.getElementById('savePreset').onclick = () => {
    download('BoltForge-preset.json', BF.presetJSON({ name: BF.suggestedFileName(S.cfg), config: S.cfg, system: S.system, sizeName: S.sizeName, fine: S.fine, partialThread: S.partialThread, colorHex: S.color, plate: S.plate, plateSettings: S.plateSettings }), 'application/json');
  };
  document.getElementById('loadPreset').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const p = BF.loadPreset(await f.text());
      S.cfg = p.config; S.system = p.system; S.sizeName = p.sizeName; S.fine = p.fine; S.partialThread = p.partialThread; S.color = p.colorHex; S.plate = p.plate; S.plateSettings = p.plateSettings;
      colorPick.value = colorHex.value = S.color; S.refit = true; S.loaded = f.name; S.modified = false; S.skipDirty = true; renderControls(); schedule();
    } catch (err) { alert(err.message); }
  };

  // ------------------------------------------------------------ thumbnails (real geometry, rendered once)
  const tv = document.createElement('canvas'); tv.width = tv.height = 192;
  const thumbViewer = new Viewer(tv, false, true);
  function thumbJobs() {
    const jobs = [], s8 = BF.metric.find(e => e.name === 'M8');
    for (const hd of BF.HEADS) jobs.push(['head' + hd, () => {
      const c = BF.defaultConfig(); BF.applyStandard(c, s8, false); c.head = hd; BF.applyHeadDefaults(c, s8); c.length = 12; c.threadLength = 12; c.drive = BF.supportsDrive(hd) ? 'Hex key (Allen)' : 'None'; BF.applyDriveDefaults(c);
      return { mesh: BF.generate(c), flip: true };
    }]);
    for (const nt of BF.NUTS) jobs.push(['nut' + nt, () => {
      const c = BF.defaultConfig(); BF.applyStandard(c, s8, false); c.kind = 'Nut'; c.nut = nt; BF.applyNutDefaults(c, s8);
      return { mesh: BF.generate(c), flip: false };
    }]);
    return jobs;
  }
  function runThumbs() {
    const jobs = thumbJobs(); let i = 0;
    const next = () => {
      if (i >= jobs.length) return; const [key, mk] = jobs[i++];
      try {
        const { mesh, flip } = mk(); const buf = toBuffer(mesh, flip);
        thumbViewer.setItems([{ buf, color: [0.78, 0.8, 0.85] }], true); thumbViewer.az = -0.75; thumbViewer.el = 0.55; thumbViewer.dist *= 0.8; thumbViewer.draw();
        const cp = document.createElement('canvas'); cp.width = cp.height = 192; cp.getContext('2d').drawImage(tv, 0, 0); thumbs[key] = cp;
        document.querySelectorAll(`canvas[data-key="${CSS.escape(key)}"]`).forEach(cv => cv.getContext('2d').drawImage(cp, 0, 0, 96, 96));
        thumbViewer.setItems([], false);
      } catch (e) { console.error('thumbnail', key, e); }
      setTimeout(next, 20);
    };
    setTimeout(next, 300);
  }

  document.getElementById('resetView').onclick = () => { viewer.az = -0.9; viewer.el = S.mode === 'plate' ? 1.0 : 0.5; viewer.fit(); if (S.mode === 'plate') { const ps = S.plateSettings; viewer.target = [ps.width / 2, ps.depth / 2, 0]; viewer.rad = Math.hypot(ps.width, ps.depth) / 2; viewer.dist = viewer.rad * 3.2; } viewer.draw(); };
  document.getElementById('topView').onclick = () => { viewer.el = 1.5; viewer.az = -1.5708; viewer.draw(); };

  const mq = window.matchMedia('(max-width:760px)'), more = document.getElementById('more');
  const syncMore = () => { if (!mq.matches) more.open = true; else if (!more.dataset.touched) more.open = false; };
  more.addEventListener('toggle', () => { if (mq.matches) more.dataset.touched = '1'; });
  mq.addEventListener ? mq.addEventListener('change', syncMore) : mq.addListener(syncMore); syncMore();
  const vt = document.getElementById('viewToggle');
  vt.onclick = () => {
    const hide = !document.body.classList.contains('hide3d'); document.body.classList.toggle('hide3d', hide);
    vt.textContent = hide ? '3D view: Off' : '3D view: On'; vt.setAttribute('aria-pressed', String(!hide));
    if (!hide) requestAnimationFrame(() => viewer.draw());
  };
  // ------------------------------------------------------------ undo / redo, share link, shortcuts, inches
  const toast = m => { const el = document.getElementById('toast'); el.textContent = m; setTimeout(() => { if (el.textContent === m) el.textContent = ''; }, 2500); };
  const snap = () => JSON.stringify({ cfg: S.cfg, system: S.system, sizeName: S.sizeName, fine: S.fine, partialThread: S.partialThread, plate: S.plate, mode: S.mode });
  const hist = { list: [], pos: -1, timer: 0, busy: false };
  function pushHist() { const s = snap(); if (hist.list[hist.pos] === s) return; hist.list.length = hist.pos + 1; hist.list.push(s); if (hist.list.length > 60) hist.list.shift(); hist.pos = hist.list.length - 1; syncHist(); }
  function syncHist() { document.getElementById('undo').disabled = hist.pos <= 0; document.getElementById('redo').disabled = hist.pos >= hist.list.length - 1; }
  function restore(s) {
    const o = JSON.parse(s); S.cfg = Object.assign(BF.defaultConfig(), o.cfg); S.system = o.system; S.sizeName = o.sizeName; S.fine = o.fine; S.partialThread = o.partialThread; S.plate = o.plate || []; S.mode = o.mode || 'part';
    viewer.plateMode = undefined; S.skipDirty = true; renderControls(); schedule();
  }
  function undo() { clearTimeout(hist.timer); pushHist(); if (hist.pos > 0) { hist.pos--; restore(hist.list[hist.pos]); syncHist(); } }
  function redo() { if (hist.pos < hist.list.length - 1) { hist.pos++; restore(hist.list[hist.pos]); syncHist(); } }
  const baseSchedule = schedule;
  schedule = function () { baseSchedule(); clearTimeout(hist.timer); hist.timer = setTimeout(pushHist, 500); };
  document.getElementById('undo').onclick = undo; document.getElementById('redo').onclick = redo;
  function copyLink(o) { // o: partState(), or a favorite, which also has a name
    const j = JSON.stringify(o);
    const url = location.href.split('#')[0] + '#s=' + btoa(unescape(encodeURIComponent(j)));
    try { history.replaceState(null, '', url); } catch (e) {}
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast('Link is in the address bar')); else toast('Link is in the address bar');
  }
  document.getElementById('share').onclick = () => copyLink(partState());
  function loadShared() {
    const m = /[#&]s=([^&]+)/.exec(location.hash); if (!m) return false;
    try {
      const o = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
      S.cfg = Object.assign(BF.defaultConfig(), o.cfg); S.system = o.system || 'Metric'; S.sizeName = o.sizeName || 'M8'; S.fine = !!o.fine; S.partialThread = !!o.partialThread;
      if (o.color) setColor(o.color);
      S.loaded = typeof o.name === 'string' && o.name ? o.name.slice(0, 40) : null; S.modified = false;
      if (o.material && BF.MATERIALS[o.material]) S.material = o.material;
      return true;
    } catch (e) { return false; }
  }
  loadShared();
  window.addEventListener('hashchange', () => { if (loadShared()) { S.mode = 'part'; viewer.plateMode = undefined; S.skipDirty = true; renderControls(); schedule(); } });
  const inchBtn = document.getElementById('units');
  const inchLabel = () => { inchBtn.textContent = S.inches ? 'Units: inches' : 'Units: mm'; };
  S.inches = LS.get('bf.inches') === '1'; inchLabel();
  inchBtn.onclick = () => { S.inches = !S.inches; LS.set('bf.inches', S.inches ? '1' : '0'); inchLabel(); renderControls(); };
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y' && !typing) { e.preventDefault(); redo(); return; }
    if (mod && k === 'enter') { e.preventDefault(); document.getElementById('addPlate').click(); return; }
    if (k === 'escape') { closeTips(); return; }
    if (typing || mod || e.altKey) return;
    if (k === 'p') document.getElementById(S.mode === 'part' ? 'modePlate' : 'modePart').click();
    else if (k === 't') document.getElementById('topView').click();
    else if (k === 'r') document.getElementById('resetView').click();
    else if (k === 's') document.getElementById('expSTL').click();
    else if (k === 'm') document.getElementById('exp3MF').click();
    else if (k === 'i') inchBtn.click();
    else if (k === '?') toast('Keys: P part/plate · T top view · R reset view · S export STL · M export 3MF · I inches · Ctrl+Z undo · Ctrl+Shift+Z redo · Ctrl+Enter add to plate');
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  S.skipDirty = true; renderControls(); schedule(); runThumbs(); pushHist();
  window.__BF = { S, regenerate, viewer, get schedule() { return schedule; }, renderControls, undo, redo, pushHist };
})();
