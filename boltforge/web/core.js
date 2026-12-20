'use strict';
// BoltForge core: geometry for bolts, nuts, washers, split bolts, plate layout, STL / 3MF export, presets.
// A port of the FastenerKit Swift sources. Pure functions, no DOM, so it runs in the browser and in Node.
const BF = (() => {
  const VERSION = '4.13';
  const PI = Math.PI, TAU = 2 * Math.PI;
  const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), Math.max(lo, hi));
  const r1 = x => Math.round(x * 10) / 10;

  // ---------------------------------------------------------------- Mesh
  class Mesh {
    constructor() { this.v = []; this.idx = []; }
    get vertexCount() { return this.v.length / 3; }
    get triangleCount() { return this.idx.length / 3; }
    addVertex(x, y, z) { this.v.push(x, y, z); return this.v.length / 3 - 1; }
    x(i) { return this.v[3 * i]; }
    y(i) { return this.v[3 * i + 1]; }
    z(i) { return this.v[3 * i + 2]; }
    addTriangle(a, b, c) {
      if (a === b || b === c || a === c) return;
      const v = this.v, A = 3 * a, B = 3 * b, C = 3 * c;
      const ux = v[B] - v[A], uy = v[B + 1] - v[A + 1], uz = v[B + 2] - v[A + 2];
      const wx = v[C] - v[A], wy = v[C + 1] - v[A + 1], wz = v[C + 2] - v[A + 2];
      const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
      if (Math.sqrt(cx * cx + cy * cy + cz * cz) < 1e-14) return;
      this.idx.push(a, b, c);
    }
    /** Same triangles with every vertex moved by f(x,y,z) -> [x,y,z]. Only proper rotations/translations. */
    mapped(f) {
      const m = new Mesh(); m.idx = this.idx.slice(); m.v = new Array(this.v.length);
      for (let i = 0; i < this.v.length; i += 3) {
        const p = f(this.v[i], this.v[i + 1], this.v[i + 2]);
        m.v[i] = p[0]; m.v[i + 1] = p[1]; m.v[i + 2] = p[2];
      }
      return m;
    }
    rotatedZ90() { return this.mapped((x, y, z) => [-y, x, z]); }
    translated(dx, dy, dz) { return this.mapped((x, y, z) => [x + dx, y + dy, z + dz]); }
    append(o, dx = 0, dy = 0, dz = 0) {
      const base = this.v.length / 3;
      for (let i = 0; i < o.v.length; i += 3) this.v.push(o.v[i] + dx, o.v[i + 1] + dy, o.v[i + 2] + dz);
      for (let i = 0; i < o.idx.length; i++) this.idx.push(o.idx[i] + base);
    }
    bounds() {
      if (!this.v.length) return null;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < this.v.length; i += 3) for (let k = 0; k < 3; k++) {
        const q = this.v[i + k]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q;
      }
      return { min: lo, max: hi };
    }
    signedVolume() {
      const v = this.v, t = this.idx; let s = 0;
      for (let i = 0; i < t.length; i += 3) {
        const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
        s += (v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1])
            - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c])
            + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])) / 6;
      }
      return s;
    }
    /** Number of edges not matched by an opposite edge (positions compared at 1e-5). 0 = closed and consistent. */
    edgeImbalance() {
      const key = i => Math.round(this.v[3 * i] * 1e5) + ',' + Math.round(this.v[3 * i + 1] * 1e5) + ',' + Math.round(this.v[3 * i + 2] * 1e5);
      const cache = new Map(); const k = i => { let s = cache.get(i); if (s === undefined) { s = key(i); cache.set(i, s); } return s; };
      const net = new Map(); const t = this.idx;
      for (let i = 0; i < t.length; i += 3) for (let e = 0; e < 3; e++) {
        const s = k(t[i + e]), d = k(t[i + (e + 1) % 3]);
        if (s === d) continue;
        if (s < d) { const q = s + '|' + d; net.set(q, (net.get(q) || 0) + 1); }
        else { const q = d + '|' + s; net.set(q, (net.get(q) || 0) - 1); }
      }
      let bad = 0; for (const v of net.values()) if (v !== 0) bad++;
      return bad;
    }
    binarySTL() {
      const n = this.triangleCount, buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
      const hdr = 'BoltForge binary STL (mm)'; for (let i = 0; i < hdr.length; i++) dv.setUint8(i, hdr.charCodeAt(i));
      dv.setUint32(80, n, true);
      let off = 84; const v = this.v, t = this.idx;
      for (let i = 0; i < n; i++) {
        const a = 3 * t[3 * i], b = 3 * t[3 * i + 1], c = 3 * t[3 * i + 2];
        const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
        const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
        dv.setFloat32(off, nx, true); dv.setFloat32(off + 4, ny, true); dv.setFloat32(off + 8, nz, true);
        dv.setFloat32(off + 12, v[a], true); dv.setFloat32(off + 16, v[a + 1], true); dv.setFloat32(off + 20, v[a + 2], true);
        dv.setFloat32(off + 24, v[b], true); dv.setFloat32(off + 28, v[b + 1], true); dv.setFloat32(off + 32, v[b + 2], true);
        dv.setFloat32(off + 36, v[c], true); dv.setFloat32(off + 40, v[c + 1], true); dv.setFloat32(off + 44, v[c + 2], true);
        off += 50;
      }
      return new Uint8Array(buf);
    }
  }

  // ---------------------------------------------------------------- Loft
  const SEG = 48;
  const theta = (i, n = SEG) => TAU * i / n;
  const circle = (r, n = SEG) => new Array(n).fill(r);
  const ring = (z, radii) => ({ z, radii });
  const pointRing = (z, n = SEG) => ({ z, radii: new Array(n).fill(0) });
  const isPoint = r => r.radii.every(x => x < 1e-9);
  function hexRadii(af, n = SEG) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (theta(i, n) % (PI / 3)) - PI / 6;
      out.push(af / 2 / Math.cos(a));
    }
    return out;
  }
  function rectRadii(hx, hy, n = SEG) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const th = theta(i, n), c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th));
      let r = Infinity;
      if (c > 1e-9) r = Math.min(r, hx / c);
      if (s > 1e-9) r = Math.min(r, hy / s);
      out.push(r);
    }
    return out;
  }
  function capToHalfPlane(radii, h) {
    const out = radii.slice(), n = out.length;
    for (let i = 0; i < n; i++) {
      const s = Math.sin(theta(i, n));
      if (s < -1e-9) out[i] = Math.min(out[i], h / -s);
    }
    return out;
  }
  function loftBuild(rings, closed, rightHand) {
    const mesh = new Mesh();
    const n = rings.length ? rings[0].radii.length : SEG;
    const idx = [];
    const cs = [], sn = [];
    for (let i = 0; i < n; i++) { cs.push(Math.cos(theta(i, n))); sn.push(Math.sin(theta(i, n))); }
    for (const r of rings) {
      if (isPoint(r)) { const v = mesh.addVertex(0, 0, r.z); idx.push(new Array(n).fill(v)); }
      else {
        const row = new Array(n);
        for (let i = 0; i < n; i++) row[i] = mesh.addVertex(r.radii[i] * cs[i], r.radii[i] * sn[i], r.z);
        idx.push(row);
      }
    }
    const pairs = closed ? rings.length : rings.length - 1;
    for (let p = 0; p < pairs; p++) {
      const a = p, b = (p + 1) % rings.length;
      const asc = rings[b].z >= rings[a].z;
      const diag = (rightHand === asc);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a0 = idx[a][i], a1 = idx[a][j], b0 = idx[b][i], b1 = idx[b][j];
        if (diag) { mesh.addTriangle(a0, a1, b1); mesh.addTriangle(a0, b1, b0); }
        else { mesh.addTriangle(a0, a1, b0); mesh.addTriangle(a1, b1, b0); }
      }
    }
    return mesh;
  }

  // ---------------------------------------------------------------- Threads
  const PROFILE = { iso: 'ISO 60°', rounded: 'Rounded', trapezoid: 'Trapezoidal (Acme-like)', square: 'Square (approx.)' };
  function threadSpec(diameter, pitch, rightHand = true, profile = PROFILE.iso) {
    const depth = 0.5413 * pitch;
    return {
      diameter, pitch, rightHand, profile, depth, rMajor: diameter / 2, rMinor: diameter / 2 - depth,
      radius(u) {
        if (profile === PROFILE.iso) {
          const k = u * 16; let t;
          if (k < 2) t = 0; else if (k < 7) t = (k - 2) / 5; else if (k < 9) t = 1; else if (k < 14) t = (14 - k) / 5; else t = 0;
          return this.rMinor + depth * t;
        }
        if (profile === PROFILE.trapezoid || profile === PROFILE.square) {
          const k = u * 16, a = profile === PROFILE.trapezoid ? 3 : 4, b = a + 2 - (profile === PROFILE.square ? 1 : 0); let t;
          const f0 = a, f1 = b, g0 = 16 - b, g1 = 16 - a;
          if (k < f0 || k >= g1) t = 0; else if (k < f1) t = (k - f0) / (f1 - f0); else if (k < g0) t = 1; else t = (g1 - k) / (g1 - g0);
          return this.rMinor + depth * t;
        }
        return this.rMinor + depth * (0.5 + 0.5 * Math.cos(TAU * (u - 0.5)));
      },
    };
  }
  function threadRadii(t, z, z0, offset = 0, n = SEG) {
    const s = t.rightHand ? 1 : -1, base = (z - z0) / t.pitch, out = new Array(n);
    for (let i = 0; i < n; i++) {
      let u = base - s * i / n; u -= Math.floor(u);
      out[i] = t.radius(u) + offset;
    }
    return out;
  }
  function gridZ(z0, z1, pitch, n = SEG) {
    const dz = pitch / n, zs = []; let j = 0;
    for (;;) { const z = z0 + j * dz; if (z >= z1 - 1e-9) break; zs.push(z); j++; }
    zs.push(z1); return zs;
  }

  // ---------------------------------------------------------------- Standards
  const E = (name, d, coarse, fine, hexAF, hexK, nutM, thinM, capDk, capK, capS) => ({ name, d, coarse, fine, hexAF, hexK, nutM, thinM, capDk, capK, capS });
  const metric = [
    E('M2', 2, 0.4, 0.25, 4, 1.4, 1.6, 1.2, 3.8, 2, 1.5), E('M2.5', 2.5, 0.45, 0.35, 5, 1.7, 2.0, 1.6, 4.5, 2.5, 2),
    E('M3', 3, 0.5, 0.35, 5.5, 2.0, 2.4, 1.8, 5.5, 3, 2.5), E('M4', 4, 0.7, 0.5, 7, 2.8, 3.2, 2.2, 7, 4, 3),
    E('M5', 5, 0.8, 0.5, 8, 3.5, 4.7, 2.7, 8.5, 5, 4), E('M6', 6, 1.0, 0.75, 10, 4.0, 5.2, 3.2, 10, 6, 5),
    E('M8', 8, 1.25, 1.0, 13, 5.3, 6.8, 4, 13, 8, 6), E('M10', 10, 1.5, 1.25, 16, 6.4, 8.4, 5, 16, 10, 8),
    E('M12', 12, 1.75, 1.5, 18, 7.5, 10.8, 6, 18, 12, 10), E('M14', 14, 2.0, 1.5, 21, 8.8, 12.8, 7, 21, 14, 12),
    E('M16', 16, 2.0, 1.5, 24, 10, 14.8, 8, 24, 16, 14), E('M18', 18, 2.5, 1.5, 27, 11.5, 15.8, 9, 27, 18, 14),
    E('M20', 20, 2.5, 1.5, 30, 12.5, 18, 10, 30, 20, 17), E('M22', 22, 2.5, 1.5, 34, 14, 19.4, 11, 33, 22, 17),
    E('M24', 24, 3.0, 2.0, 36, 15, 21.5, 12, 36, 24, 19),
  ];
  const inch = x => x * 25.4;
  const imperial = [
    E('#6', inch(0.138), 25.4 / 32, 25.4 / 40, inch(0.25), inch(0.109), inch(0.109), inch(0.075), inch(0.226), inch(0.138), inch(0.0938)),
    E('#8', inch(0.164), 25.4 / 32, 25.4 / 36, inch(0.34375), inch(0.125), inch(0.125), inch(0.094), inch(0.270), inch(0.164), inch(0.125)),
    E('#10', inch(0.190), 25.4 / 24, 25.4 / 32, inch(0.375), inch(0.150), inch(0.125), inch(0.094), inch(0.312), inch(0.190), inch(0.156)),
    E('1/4"', inch(0.25), 25.4 / 20, 25.4 / 28, inch(0.4375), inch(0.172), inch(0.219), inch(0.156), inch(0.375), inch(0.25), inch(0.1875)),
    E('5/16"', inch(0.3125), 25.4 / 18, 25.4 / 24, inch(0.5), inch(0.219), inch(0.266), inch(0.1875), inch(0.469), inch(0.3125), inch(0.25)),
    E('3/8"', inch(0.375), 25.4 / 16, 25.4 / 24, inch(0.5625), inch(0.25), inch(0.328), inch(0.219), inch(0.562), inch(0.375), inch(0.3125)),
    E('7/16"', inch(0.4375), 25.4 / 14, 25.4 / 20, inch(0.625), inch(0.297), inch(0.375), inch(0.25), inch(0.656), inch(0.4375), inch(0.375)),
    E('1/2"', inch(0.5), 25.4 / 13, 25.4 / 20, inch(0.75), inch(0.344), inch(0.4375), inch(0.3125), inch(0.75), inch(0.5), inch(0.375)),
  ];
  const nearestMetric = d => metric.reduce((a, b) => Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a);

  const washerSmall = [[2, 2.2, 4.5, 0.3], [3, 3.2, 6, 0.5], [4, 4.3, 8, 0.5], [5, 5.3, 9, 1.0], [6, 6.4, 11, 1.6], [8, 8.4, 15, 1.6], [10, 10.5, 18, 1.6], [12, 13, 20, 2.0], [16, 17, 28, 2.5], [20, 21, 34, 3.0], [24, 25, 39, 4.0]];
  const washerNormal = [[2, 2.2, 5, 0.3], [2.5, 2.7, 6, 0.5], [3, 3.2, 7, 0.5], [4, 4.3, 9, 0.8], [5, 5.3, 10, 1.0], [6, 6.4, 12, 1.6], [8, 8.4, 16, 1.6], [10, 10.5, 20, 2.0], [12, 13, 24, 2.5], [14, 15, 28, 2.5], [16, 17, 30, 3.0], [20, 21, 37, 3.0], [24, 25, 44, 4.0]];
  const washerLarge = [[3, 3.2, 9, 0.8], [4, 4.3, 12, 1.0], [5, 5.3, 15, 1.2], [6, 6.4, 18, 1.6], [8, 8.4, 24, 2.0], [10, 10.5, 30, 2.5], [12, 13, 37, 3.0], [16, 17, 50, 3.0], [20, 21, 60, 4.0], [24, 25, 72, 5.0]];
  function washerDims(size, d) {
    const table = size === 'Small' ? washerSmall : size === 'Large' ? washerLarge : washerNormal;
    const f = table[0], l = table[table.length - 1];
    if (d <= f[0]) { const k = d / f[0]; return { inner: f[1] * k, outer: f[2] * k, thickness: Math.max(0.2, f[3] * k) }; }
    if (d >= l[0]) { const k = d / l[0]; return { inner: l[1] * k, outer: l[2] * k, thickness: l[3] * k }; }
    for (let i = 0; i < table.length - 1; i++) {
      const a = table[i], b = table[i + 1];
      if (d >= a[0] && d <= b[0]) {
        const t = (d - a[0]) / (b[0] - a[0]);
        return { inner: a[1] + (b[1] - a[1]) * t, outer: a[2] + (b[2] - a[2]) * t, thickness: a[3] + (b[3] - a[3]) * t };
      }
    }
    return { inner: d * 1.05, outer: d * 2, thickness: d * 0.15 };
  }

  // ---------------------------------------------------------------- Config
  const HEADS = ['Hex', 'Socket cap', 'Button', 'Countersunk', 'Pan', 'Carriage', 'Square head', 'T-bolt', 'Eye ring', 'Knurled thumb', 'Wing', 'Set screw', 'Threaded rod'];
  const DRIVES = ['Hex key (Allen)', 'Torx', 'Phillips', 'Slot', 'Square (Robertson)', 'None'];
  const NUTS = ['Hex', 'Thin (jam)', 'Square', 'Flange', 'Cap (acorn)', 'Wing', 'Knurled thumb', 'Star knob', 'Lock (prevailing)'];
  const driveHeads = ['Socket cap', 'Button', 'Countersunk', 'Pan', 'Set screw'];
  const supportsDrive = h => driveHeads.includes(h);
  const driveSizeLabel = d => ({ 'Hex key (Allen)': 'Hex key size (across flats)', 'Torx': 'Torx size (tip to tip)', 'Phillips': 'Phillips size (tip to tip)', 'Slot': 'Slot width', 'Square (Robertson)': 'Square size (across flats)', 'None': 'Drive size' })[d];
  const nutSizeLabel = n => n === 'Wing' ? 'Wing span' : (n === 'Knurled thumb' || n === 'Star knob') ? 'Knob diameter' : 'Across flats';
  const nutHasFlats = n => ['Hex', 'Thin (jam)', 'Square', 'Flange', 'Cap (acorn)', 'Lock (prevailing)'].includes(n);

  const MATERIALS = {
    'PLA+': { clearance: 0.6, pinClearance: 0.15, density: 1.24, sxy: 45, sz: 20 }, 'PLA': { clearance: 0.25, pinClearance: 0.15, density: 1.24, sxy: 50, sz: 20 },
    'PETG': { clearance: 0.35, pinClearance: 0.20, density: 1.27, sxy: 40, sz: 22 }, 'ABS / ASA': { clearance: 0.30, pinClearance: 0.15, density: 1.05, sxy: 35, sz: 20 },
    'Resin': { clearance: 0.15, pinClearance: 0.10, density: 1.10, sxy: 40, sz: 30 },
  };
  function defaultConfig() {
    return {
      kind: 'Bolt', diameter: 8, pitch: 1.25, leftHand: false, profile: PROFILE.iso, clearance: 0.6, threadRunout: false, taper: 0, neckHeight: 5, smoothHex: false, washerFace: false, headWidth: 0,
      standoffStyle: 'Male-Female', standoffBody: 'Hex', standoffAF: 13, standoffLength: 24, standoffStud: 10, standoffBore: 0,
      head: 'Hex', headDiameter: 13, headHeight: 5.3, driveSize: 6, driveDepth: 4, drive: 'Hex key (Allen)', driveBase: 6,
      knurlCount: 24, knurlDepth: 0.6, wingThickness: 4, length: 30, threadLength: 30, holeDiameter: 0,
      printMode: 'Upright', flatCut: 0.6, splitBolt: false, pinDiameter: 0, pinClearance: 0.15,
      nut: 'Hex', nutAF: 13, nutHeight: 6.8, nutChamfer: true, nutFlangeD: 17.6, nutFlangeT: 2, nutWingThickness: 4,
      nutKnurlCount: 28, nutKnurlDepth: 0.6, nutStarPoints: 5, nutStarDepth: 4, flatBottom: false,
      washerShape: 'Round', washerSize: 'Normal', washerInner: 8.4, washerOuter: 16, washerThickness: 1.6, washerChamfer: 0.3,
    };
  }
  function applyDriveDefaults(c) {
    switch (c.drive) {
      case 'Hex key (Allen)': c.driveSize = c.driveBase; break;
      case 'Torx': case 'Phillips': c.driveSize = r1(c.driveBase * 1.15); break;
      case 'Square (Robertson)': c.driveSize = r1(c.driveBase * 0.8); break;
      case 'Slot': c.driveSize = Math.max(0.6, r1(0.2 * c.diameter)); break;
    }
  }
  function applyHeadDefaults(c, s) {
    const d = c.diameter; c.driveBase = s.capS;
    switch (c.head) {
      case 'Hex': case 'Threaded rod': c.headDiameter = s.hexAF; c.headHeight = s.hexK; break;
      case 'Socket cap': c.headDiameter = s.capDk; c.headHeight = s.capK; c.driveDepth = Math.max(1, r1(s.capK * 0.55)); break;
      case 'Button': c.headDiameter = r1(1.75 * d); c.headHeight = r1(0.55 * d); c.driveDepth = Math.max(1, r1(c.headHeight * 0.55)); break;
      case 'Countersunk': c.headDiameter = r1(2 * d); c.headHeight = r1(0.5 * d + 0.4); c.driveDepth = Math.max(1, r1(c.headHeight * 0.55)); break;
      case 'Pan': c.headDiameter = r1(2 * d); c.headHeight = r1(0.7 * d); c.driveDepth = Math.max(1, r1(c.headHeight * 0.6)); break;
      case 'Square head': c.headDiameter = r1(1.7 * d); c.headHeight = r1(0.65 * d); break;
      case 'T-bolt': c.headDiameter = r1(2.6 * d); c.headWidth = r1(1.6 * d + 1); c.headHeight = r1(0.55 * d); break;
      case 'Eye ring': c.headDiameter = r1(3.6 * d); c.headHeight = r1(0.9 * d); break;
      case 'Carriage': c.headDiameter = r1(2.2 * d); c.headHeight = r1(0.45 * d + 0.4); c.neckHeight = r1(0.7 * d); break;
      case 'Knurled thumb':
        c.headDiameter = r1(2.5 * d); c.headHeight = Math.max(4, r1(d));
        c.knurlDepth = Math.min(1.2, Math.max(0.3, r1(0.03 * c.headDiameter)));
        c.knurlCount = Math.min(48, Math.max(12, Math.round(PI * c.headDiameter / 2.2))); break;
      case 'Wing': c.headDiameter = r1(4 * d); c.headHeight = r1(1.6 * d); c.wingThickness = Math.max(2, r1(0.5 * d)); break;
      case 'Set screw': c.driveBase = Math.max(0.8, r1(0.67 * s.capS)); c.driveDepth = Math.max(1, r1(0.5 * d)); break;
    }
    applyDriveDefaults(c);
  }
  function applyNutDefaults(c, s) {
    const d = c.diameter; c.nutAF = s.hexAF; c.nutHeight = s.nutM;
    switch (c.nut) {
      case 'Thin (jam)': c.nutHeight = s.thinM; break;
      case 'Lock (prevailing)': c.nutHeight = r1(1.4 * s.nutM); break;
      case 'Flange': c.nutHeight = r1(d); c.nutFlangeD = r1(2.2 * d); c.nutFlangeT = Math.max(1, r1(0.25 * d)); break;
      case 'Cap (acorn)': c.nutHeight = r1(1.8 * d + 0.6); break;
      case 'Wing': c.nutAF = r1(4.5 * d); c.nutHeight = r1(2 * d); c.nutWingThickness = Math.max(2, r1(0.5 * d)); break;
      case 'Knurled thumb':
        c.nutAF = r1(2.7 * d); c.nutHeight = Math.max(5, r1(1.1 * d));
        c.nutKnurlDepth = Math.min(1.2, Math.max(0.3, r1(0.03 * c.nutAF)));
        c.nutKnurlCount = Math.min(48, Math.max(12, Math.round(PI * c.nutAF / 2.2))); break;
      case 'Star knob': c.nutAF = r1(3.2 * d); c.nutHeight = r1(1.4 * d); c.nutStarPoints = 5; c.nutStarDepth = r1(0.3 * c.nutAF / 2); break;
    }
  }
  function applyWasher(c) {
    if (c.washerSize === 'Custom') return;
    const w = washerDims(c.washerSize, c.diameter);
    c.washerInner = w.inner; c.washerOuter = w.outer; c.washerThickness = w.thickness;
  }
  function applyStandard(c, s, fine) {
    c.diameter = s.d; c.pitch = fine ? s.fine : s.coarse;
    applyHeadDefaults(c, s); applyNutDefaults(c, s); applyWasher(c); applyStandoffDefaults(c, s);
  }
  function applyStandoffDefaults(c, s) {
    const d = c.diameter, k = d / s.d;
    c.standoffAF = r1(s.hexAF * k); c.standoffLength = r1(Math.max(8, 3 * d)); c.standoffStud = r1(Math.max(6, 1.2 * d)); c.standoffBore = 0;
  }

  // ---------------------------------------------------------------- Heads and drives
  const HeadGeo = {
    rim: H => Math.min(0.4, 0.15 * H),
    capChamfer: hd => Math.min(0.8, 0.05 * hd),
    hubRadius: (c, rMajor) => Math.max(rMajor + 1.2, 0.175 * c.headDiameter),
    topRadius(c, tipR) {
      const R = c.headDiameter / 2;
      switch (c.head) {
        case 'Socket cap': return R - this.capChamfer(c.headDiameter);
        case 'Button': return 0.6 * R;
        case 'Pan': return 0.82 * R;
        case 'Countersunk': return R - Math.min(0.3, this.rim(c.headHeight));
        case 'Set screw': return tipR;
        default: return 0;
      }
    },
    driveMargin: h => h === 'Set screw' ? 0.25 : 0.8,
    maxDepth(c, ext, rMajor) {
      const H = c.headHeight;
      if (c.head === 'Set screw') return Math.max(0, c.length - 1.0);
      if (c.head === 'Countersunk') {
        const R = c.headDiameter / 2, rim = this.rim(H), run = R - rMajor; let d = H - 0.8;
        if (run > 1e-9) d = Math.min(d, rim + (R - ext - 0.4) * (H - rim) / run);
        return Math.max(0, d);
      }
      return Math.max(0, H - 0.8);
    },
  };
  const TORX_INNER = 0.72;
  const Drives = {
    minSize: s => s === 'Slot' ? 0.5 : 1.0,
    maxSize(s, topR, margin) {
      const r = Math.max(0, topR - margin);
      switch (s) {
        case 'Hex key (Allen)': return 2 * Math.cos(PI / 6) * r;
        case 'Torx': case 'Phillips': return 2 * r;
        case 'Square (Robertson)': return Math.SQRT2 * r;
        case 'Slot': return Math.max(0, 2 * (topR - 1.1));
        default: return 0;
      }
    },
    extent(s, size, topR) {
      switch (s) {
        case 'Hex key (Allen)': return size / (2 * Math.cos(PI / 6));
        case 'Torx': case 'Phillips': return size / 2;
        case 'Square (Robertson)': return size / 2 * Math.SQRT2;
        case 'Slot': return Math.max(0, topR - 0.6);
        default: return 0;
      }
    },
    inradius(s, size) {
      switch (s) {
        case 'Hex key (Allen)': case 'Square (Robertson)': case 'Slot': return size / 2;
        case 'Torx': return size / 2 * TORX_INNER;
        case 'Phillips': return 0.11 * size * Math.SQRT2;
        default: return 0;
      }
    },
    radii(s, size, f, n, topR) {
      switch (s) {
        case 'Hex key (Allen)': return hexRadii(size, n);
        case 'Square (Robertson)': return rectRadii(size / 2, size / 2, n);
        case 'Torx': {
          const ro = size / 2, ri = ro * TORX_INNER, rm = (ro + ri) / 2, amp = (ro - ri) / 2, out = [];
          for (let i = 0; i < n; i++) out.push(rm + amp * Math.cos(6 * theta(i, n)));
          return out;
        }
        case 'Phillips': {
          const a = size / 2 * (1 - 0.55 * f), b = 0.11 * size;
          const x = rectRadii(a, b, n), y = rectRadii(b, a, n);
          return x.map((v, i) => Math.max(v, y[i]));
        }
        case 'Slot': {
          const hy = size / 2, len = Math.max(topR - 0.6, hy + 0.1), hx = Math.sqrt(len * len - hy * hy);
          return rectRadii(hx, hy, n);
        }
        default: return circle(0, n);
      }
    },
    yExtent(s, size, n, topR) {
      const r = this.radii(s, size, 0, n, topR); let m = 0;
      for (let i = 0; i < n; i++) m = Math.max(m, r[i] * Math.abs(Math.sin(theta(i, n))));
      return m;
    },
  };

  // ---------------------------------------------------------------- Bolt
  function activeDrive(c) {
    if (!supportsDrive(c.head) || c.drive === 'None' || c.driveSize < Drives.minSize(c.drive) || c.driveDepth < 0.5) return 'None';
    return c.drive;
  }
  function boltSegments(c) {
    const d = activeDrive(c);
    switch (c.head) {
      case 'Hex': return c.smoothHex ? 96 : SEG;
      case 'Threaded rod': case 'Square head': case 'Eye ring': return SEG;
      case 'Socket cap': case 'Set screw': return (d === 'Hex key (Allen)' || d === 'None') ? SEG : 96;
      default: return 96;
    }
  }
  const faceHeight = c => Math.max(0.4, Math.round(0.06 * c.diameter * 100) / 100);
  function boltLayout(c, t) {
    const head = c.head, H = (head === 'Threaded rod' || head === 'Set screw') ? 0 : head === 'Eye ring' ? c.headDiameter : c.headHeight + (head === 'Carriage' ? c.neckHeight : head === 'Hex' && c.washerFace ? faceHeight(c) : 0);
    const tipR = Math.max(0.2, t.rMinor - 0.1 * t.pitch), topR = HeadGeo.topRadius(c, tipR), n = boltSegments(c);
    let drive = activeDrive(c), depth = 0, size = 0;
    if (drive !== 'None') {
      size = c.driveSize;
      const ext = Drives.extent(drive, size, topR);
      depth = Math.min(c.driveDepth, HeadGeo.maxDepth(c, ext, t.rMajor));
      if (depth < 0.5) { drive = 'None'; depth = 0; size = 0; }
    }
    let holeR = c.holeDiameter / 2; holeR = Math.min(holeR, t.rMinor - 0.1 * t.pitch - 0.3);
    let yExt = 0;
    if (drive !== 'None') { holeR = Math.min(holeR, Drives.inradius(drive, size) - 0.4); yExt = Drives.yExtent(drive, size, n, topR); }
    if (holeR < 0.2) holeR = 0;
    const eyeStart = head === 'Eye ring' ? c.headDiameter - c.headHeight / 2 : 0;
    return { head, H, drive, driveSize: size, depth, holeR, n, topR, yExtent: yExt, eyeStart };
  }
  function flatDistance(c) {
    if (c.printMode !== 'Flat') return null;
    const t = threadSpec(c.diameter, c.pitch, !c.leftHand, c.profile), l = boltLayout(c, t);
    let h = t.rMajor - c.flatCut;
    if (l.yExtent > 0) h = Math.max(h, l.yExtent + 0.6);
    if (l.holeR > 0) h = Math.max(h, l.holeR + 0.6);
    return h;
  }
  function dome(R, H, rTop, zr, n) {
    const rings = [], K = 10;
    for (let k = 0; k <= K; k++) { const u = k / K; rings.push(ring(zr * u, circle(rTop + (R - rTop) * Math.sin(PI / 2 * u), n))); }
    if (H > zr + 1e-9) rings.push(ring(H, circle(R, n)));
    return rings;
  }
  function headRings(c, l, t) {
    const n = l.n, H = l.H, R = c.headDiameter / 2, circ = r => circle(r, n);
    switch (l.head) {
      case 'Socket cap': { const bc = HeadGeo.capChamfer(c.headDiameter); return [ring(0, circ(R - bc)), ring(bc, circ(R)), ring(H, circ(R))]; }
      case 'Button': return dome(R, H, 0.6 * R, H, n);
      case 'Pan': return dome(R, H, 0.82 * R, 0.55 * H, n);
      case 'Countersunk': {
        const rim = HeadGeo.rim(H), cb = Math.min(0.3, rim);
        const r = [ring(0, circ(R - cb)), ring(cb, circ(R))];
        if (rim > cb + 1e-9) r.push(ring(rim, circ(R)));
        r.push(ring(H, circ(t.rMajor))); return r;
      }
      case 'Carriage': {
        const nh = 0.95 * t.rMajor, Hd = c.headHeight;
        return [...dome(R, Hd, 0.5 * R, Hd, n), ring(Hd, rectRadii(nh, nh, n)), ring(l.H, rectRadii(nh, nh, n))];
      }
      case 'Knurled thumb': {
        const kd = c.knurlDepth, cnt = c.knurlCount, kn = [];
        for (let i = 0; i < n; i++) { const f = cnt * i / n, fr = f - Math.floor(f); kn.push(R - kd * Math.abs(2 * fr - 1)); }
        return [ring(0, circ(R - kd)), ring(kd, kn), ring(H, kn)];
      }
      case 'Wing': {
        const hub = HeadGeo.hubRadius(c, t.rMajor), tw = c.wingThickness, rings = [], K = 10;
        for (let k = 0; k <= K; k++) {
          const u = k / K, lw = hub + (R - hub) * (1 - Math.pow(u, 1.6));
          rings.push(ring(H * u, rectRadii(lw, tw / 2, n).map(x => Math.max(x, hub))));
        }
        return rings;
      }
      case 'Threaded rod': case 'Set screw': return [];
      case 'Square head': {
        const s = R, sq = rectRadii(s, s, n), cb = Math.min(0.6, H / 3, 0.2 * s), k = 1 - cb / s;
        return [ring(0, sq.map(x => x * k)), ring(cb, sq), ring(H, sq)];
      }
      case 'T-bolt': {
        const hx = R, hy = Math.min(R, c.headWidth / 2), rr = rectRadii(hx, hy, n), cb = Math.min(0.6, H / 3, 0.2 * hy), k = 1 - cb / hy;
        return [ring(0, rr.map(x => x * k)), ring(cb, rr), ring(H, rr)];
      }
      case 'Eye ring': return [ring(l.eyeStart, circle(t.rMajor, n))];
      default: { // Hex
        const af = c.headDiameter, rf = af / 2, rc = rf / Math.cos(PI / 6), Hh = c.headHeight;
        const cb = Math.min(Math.max(0.2, (rc - rf) * Math.tan(PI / 6)), Hh / 3), hex = hexRadii(af, n);
        const r = [...ramp(hex, rf, rc, 0, cb, true, c.smoothHex ? 8 : 4), ring(Hh, hex)];
        if (c.washerFace && H > Hh + 1e-9) { r.push(ring(Hh, circ(0.95 * rf))); r.push(ring(H, circ(0.95 * rf))); }
        return r;
      }
    }
  }
  // Smooth chamfer: intermediate rings follow a cone cut through the polygon so the facets stay clean.
  function ramp(outer, rf, rc, z0, cb, up, K = 4) {
    const rs = [];
    for (let k = 0; k <= K; k++) {
      const f = k / K, rr = rf + (rc - rf) * f;
      rs.push(ring(up ? z0 + cb * f : z0 - cb * f, k === K ? outer : outer.map(x => Math.min(x, rr))));
    }
    return up ? rs : rs.reverse();
  }
  function boltSkeleton(c) {
    const t = threadSpec(c.diameter, c.pitch, !c.leftHand, c.profile), rMaj = t.rMajor, l = boltLayout(c, t), n = l.n;
    const hasHead = l.head !== 'Threaded rod' && l.head !== 'Set screw', H = l.H, holeR = l.holeR, total = H + c.length;
    const fullThread = c.threadLength >= c.length - 1e-9, zT0 = fullThread ? H : total - c.threadLength;
    const tipR = Math.max(0.2, t.rMinor - 0.1 * t.pitch);
    let body = [], firstZ = l.eyeStart;
    if (l.drive !== 'None') {
      firstZ = l.depth;
      const steps = l.drive === 'Phillips' ? [1, 0.5, 0] : [1, 0];
      for (const f of steps) body.push(ring(l.depth * f, Drives.radii(l.drive, l.driveSize, f, n, l.topR)));
    }
    body = body.concat(headRings(c, l, t));
    if (hasHead && zT0 > H + 1e-9) { body.push(ring(H, circle(rMaj, n))); body.push(ring(zT0, circle(rMaj, n))); }
    for (const z of gridZ(zT0, total, t.pitch, n)) {
      const r = threadRadii(t, z, zT0, 0, n);
      if (c.threadRunout && hasHead && zT0 > H + 1e-9) {
        const u = Math.min(1, Math.max(0, (z - zT0) / (1.2 * t.pitch))), sm = u * u * (3 - 2 * u);
        for (let i = 0; i < n; i++) r[i] = rMaj - (rMaj - r[i]) * sm;
      }
      if (c.taper > 0) { const k = c.taper * (z - zT0) / Math.max(1e-9, total - zT0); for (let i = 0; i < n; i++) r[i] -= k; }
      const capEnd = tipR + (total - z), capStart = hasHead ? Infinity : tipR + (z - zT0), cap = Math.min(capEnd, capStart);
      for (let i = 0; i < n; i++) r[i] = Math.min(r[i], cap);
      body.push(ring(z, r));
    }
    const first = holeR > 0 ? ring(firstZ, circle(holeR, n)) : pointRing(firstZ, n);
    const last = holeR > 0 ? ring(total, circle(holeR, n)) : pointRing(total, n);
    return { rings: [first, ...body, last], thread: t, layout: l, headHeight: H, total, threadStart: zT0, tipR, hasHead };
  }
  // Eye ring: a torus in the plane that contains the bolt axis. It overlaps the shank end, and the slicer merges the overlap.
  function eyeTorus(c, flatH) {
    const D = c.headDiameter, T = Math.min(c.headHeight, 0.6 * D), tr = T / 2, Rm = D / 2 - tr, zc = D / 2, nu = 64, nv = 20, m = new Mesh();
    const ids = [];
    for (let i = 0; i < nu; i++) {
      const th = TAU * i / nu, row = [];
      for (let j = 0; j < nv; j++) {
        const ph = TAU * j / nv, rr = Rm + tr * Math.cos(ph);
        let x = rr * Math.cos(th), y = tr * Math.sin(ph), z = zc + rr * Math.sin(th);
        if (flatH !== null) { const sy = y + tr; [x, y, z] = [z, x, sy]; }
        row.push(m.addVertex(x, y, z));
      }
      ids.push(row);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = ids[i][j], b = ids[(i + 1) % nu][j], d2 = ids[i][(j + 1) % nv], e = ids[(i + 1) % nu][(j + 1) % nv];
      m.addTriangle(a, b, e); m.addTriangle(a, e, d2);
    }
    if (m.signedVolume() < 0) { const t = m.idx; for (let k = 0; k + 2 < t.length; k += 3) { const s = t[k + 1]; t[k + 1] = t[k + 2]; t[k + 2] = s; } }
    return m;
  }
  function buildBolt(c) {
    const sk = boltSkeleton(c), holeR = sk.layout.holeR;
    let rings = sk.rings;
    const flatH = flatDistance(c);
    if (flatH !== null) rings = rings.map(r => ring(r.z, capToHalfPlane(r.radii, flatH)));
    let mesh = loftBuild(rings, holeR > 0, !c.leftHand);
    if (flatH !== null) mesh = mesh.mapped((x, y, z) => [z, x, y + flatH]);
    if (c.head === 'Eye ring') mesh.append(eyeTorus(c, flatH));
    return mesh;
  }

  // ---------------------------------------------------------------- Washer
  function buildWasher(c) {
    const ri = c.washerInner / 2, ro = c.washerOuter / 2, T = c.washerThickness, ch = c.washerChamfer;
    const pts = [[ri + ch, 0, false], [ro - ch, 0, true], [ro, ch, true], [ro, T - ch, true], [ro - ch, T, true], [ri + ch, T, false], [ri, T - ch, false], [ri, ch, false]];
    const clean = [];
    for (const p of pts) { const l = clean[clean.length - 1]; if (l && Math.abs(l[0] - p[0]) < 1e-9 && Math.abs(l[1] - p[1]) < 1e-9) continue; clean.push(p); }
    if (clean.length > 1) { const f = clean[0], l = clean[clean.length - 1]; if (Math.abs(l[0] - f[0]) < 1e-9 && Math.abs(l[1] - f[1]) < 1e-9) clean.pop(); }
    const square = c.washerShape === 'Square';
    const rings = clean.map(p => (square && p[2]) ? ring(p[1], rectRadii(p[0], p[0])) : ring(p[1], circle(p[0])));
    return loftBuild(rings, true, true);
  }

  // ---------------------------------------------------------------- Nuts
  const NutGeo = {
    hubRadius: (c, rBore) => Math.max(rBore + 2.0, 0.16 * c.nutAF),
    capLevels(c, rBore) {
      const H = c.nutHeight, hexH = 0.55 * H, domeH = H - hexH, rf = c.nutAF / 2;
      const ratio = Math.min(0.999, (rBore + 0.8) / rf), sMax = Math.sqrt(1 - ratio * ratio);
      return { hexH, boreDepth: hexH + Math.min(0.5, sMax) * domeH };
    },
    starRadii(c, n) {
      const ro = c.nutAF / 2, rv = ro - c.nutStarDepth, k = c.nutStarPoints, out = [];
      for (let i = 0; i < n; i++) { const w = 0.5 + 0.5 * Math.cos(k * theta(i, n)); out.push(rv + (ro - rv) * Math.sqrt(w)); }
      return out;
    },
  };
  const nutSegments = c => (c.smoothHex && (c.nut === 'Hex' || c.nut === 'Thin (jam)' || c.nut === 'Lock (prevailing)' || c.nut === 'Square' || c.nut === 'Flange' || c.nut === 'Cap (acorn)')) || (c.nut === 'Wing' || c.nut === 'Knurled thumb' || c.nut === 'Star knob') ? 96 : SEG;
  function nutOuterRings(c, t, n, rBore) {
    const H = c.nutHeight, af = c.nutAF, rf = af / 2, circ = r => circle(r, n);
    function prism(outer, rc, z0, z1, topRound, bottomFlat) {
      const cb = c.nutChamfer ? Math.min(Math.max(0.2, (rc - rf) * Math.tan(PI / 6)), (z1 - z0) / 3) : 0;
      const r = [];
      if (c.nutChamfer) {
        if (bottomFlat) r.push(ring(z0, outer));
        else r.push(...ramp(outer, rf, rc, z0, cb, true, c.smoothHex ? 8 : 4));
        if (topRound) r.push(...ramp(outer, rf, rc, z1, cb, false, c.smoothHex ? 8 : 4));
        else { r.push(ring(z1 - cb, outer)); r.push(ring(z1, outer)); }
      } else { r.push(ring(z0, outer)); r.push(ring(z1, outer)); }
      return r;
    }
    switch (c.nut) {
      case 'Hex': case 'Thin (jam)': case 'Lock (prevailing)': {
        const rc = rf / Math.cos(PI / 6);
        return { rings: prism(hexRadii(af, n), rc, 0, H, true, c.flatBottom), rMin: rf };
      }
      case 'Square': {
        const rc = rf * Math.SQRT2;
        return { rings: prism(rectRadii(rf, rf, n), rc, 0, H, true, c.flatBottom), rMin: rf };
      }
      case 'Flange': {
        const Rf = c.nutFlangeD / 2, T = c.nutFlangeT, fc = Math.min(0.4, T / 2), hex = hexRadii(af, n), r = [];
        if (c.flatBottom) r.push(ring(0, circ(Rf)));
        else { r.push(ring(0, circ(Rf - fc))); r.push(ring(fc, circ(Rf))); }
        r.push(ring(T, circ(Rf)));
        r.push(...prism(hex, rf / Math.cos(PI / 6), T, H, true, true));
        return { rings: r, rMin: rf };
      }
      case 'Cap (acorn)': {
        const { hexH } = NutGeo.capLevels(c, rBore), hex = hexRadii(af, n);
        const r = prism(hex, rf / Math.cos(PI / 6), 0, hexH, true, c.flatBottom);
        if (!c.nutChamfer) r.push(ring(hexH, circ(rf)));
        const domeH = H - hexH, K = 8;
        for (let k = 1; k < K; k++) { const u = k / K; r.push(ring(hexH + domeH * Math.sin(PI / 2 * u), circ(rf * Math.cos(PI / 2 * u)))); }
        r.push(pointRing(H, n));
        return { rings: r, rMin: rf };
      }
      case 'Wing': {
        const hubR = NutGeo.hubRadius(c, rBore), tw = c.nutWingThickness, r = [], K = 10;
        for (let k = 0; k <= K; k++) {
          const u = k / K, lw = hubR + (rf - hubR) * (1 - Math.pow(u, 1.6));
          r.push(ring(H * u, rectRadii(lw, tw / 2, n).map(x => Math.max(x, hubR))));
        }
        return { rings: r, rMin: hubR };
      }
      case 'Knurled thumb': {
        const kd = c.nutKnurlDepth, cnt = c.nutKnurlCount, kn = [];
        for (let i = 0; i < n; i++) { const f = cnt * i / n, fr = f - Math.floor(f); kn.push(rf - kd * Math.abs(2 * fr - 1)); }
        return { rings: [ring(0, circ(rf - kd)), ring(kd, kn), ring(H - kd, kn), ring(H, circ(rf - kd))], rMin: rf - kd };
      }
      default: { // Star knob
        const star = NutGeo.starRadii(c, n), ch = Math.min(1.0, 0.15 * H), small = star.map(x => x - ch);
        return { rings: [ring(0, small), ring(ch, star), ring(H - ch, star), ring(H, small)], rMin: c.nutAF / 2 - c.nutStarDepth - ch };
      }
    }
  }
  function buildNut(c) {
    const t = threadSpec(c.diameter, c.pitch, !c.leftHand, c.profile), clr = c.clearance, n = nutSegments(c), H = c.nutHeight;
    const rBore = t.rMajor + clr, isCap = c.nut === 'Cap (acorn)';
    const outer = nutOuterRings(c, t, n, rBore), rings = outer.rings, rMin = outer.rMin;
    let boreTop = H;
    if (isCap) { boreTop = NutGeo.capLevels(c, rBore).boreDepth; rings.push(pointRing(boreTop, n)); }
    const c0 = Math.min(0.9 * t.pitch, boreTop / 3), csR = Math.min(rBore + c0, rMin - 0.3);
    const zs = gridZ(0, boreTop, t.pitch, n).reverse();
    for (const z of zs) {
      let off = clr;
      if (c.nut === 'Lock (prevailing)') { const u = Math.min(1, Math.max(0, (z - 0.6 * boreTop) / (0.12 * boreTop))); off = clr * (1 - 0.6 * u * u * (3 - 2 * u)); }
      const r = threadRadii(t, z, 0, off, n);
      const cs = isCap ? (csR - z) : Math.max(csR - z, csR - (boreTop - z));
      for (let i = 0; i < n; i++) r[i] = Math.max(r[i], cs);
      rings.push(ring(z, r));
    }
    return loftBuild(rings, true, !c.leftHand);
  }

  // ---------------------------------------------------------------- Standoff / coupling
  // Male-Female: hex or round body with a blind internal thread opening on the bed and an external stud on top.
  // Female-Female: a long nut (coupling) with the thread through the whole body.
  function buildStandoff(c) {
    const t = threadSpec(c.diameter, c.pitch, !c.leftHand, c.profile), clr = c.clearance, hexBody = c.standoffBody === 'Hex';
    const n = (hexBody && c.smoothHex) ? 96 : SEG, Lb = c.standoffLength, af = c.standoffAF, rf = af / 2, rc = hexBody ? rf / Math.cos(PI / 6) : rf;
    const K = c.smoothHex ? 8 : 4, rBore = t.rMajor + clr, through = c.standoffStyle === 'Female-Female';
    const cb = Math.min(Math.max(0.3, hexBody ? (rc - rf) * Math.tan(PI / 6) : 0.5), Lb / 4);
    const body = [], outer = hexBody ? hexRadii(af, n) : null;
    if (hexBody) { body.push(...ramp(outer, rf, rc, 0, cb, true, K), ...ramp(outer, rf, rc, Lb, cb, false, K)); }
    else body.push(ring(0, circle(rf - cb, n)), ring(cb, circle(rf, n)), ring(Lb - cb, circle(rf, n)), ring(Lb, circle(rf - cb, n)));
    const boreTop = through ? Lb : (c.standoffBore > 0 ? c.standoffBore : Math.min(Lb - 1.5, Math.max(8, 1.2 * c.diameter)));
    const c0 = Math.min(0.9 * t.pitch, boreTop / 3), csR = Math.min(rBore + c0, (hexBody ? rf : rf) - 0.3);
    const boreRings = [];
    for (const z of gridZ(0, boreTop, t.pitch, n).reverse()) {
      const r = threadRadii(t, z, 0, clr, n), cs = through ? Math.max(csR - z, csR - (boreTop - z)) : (csR - z);
      for (let i = 0; i < n; i++) r[i] = Math.max(r[i], cs);
      boreRings.push(ring(z, r));
    }
    if (through) return loftBuild([...body, ...boreRings], true, !c.leftHand);
    const Ls = c.standoffStud, total = Lb + Ls, tipR = Math.max(0.2, t.rMinor - 0.1 * t.pitch), stud = [];
    for (const z of gridZ(Lb, total, t.pitch, n)) {
      const r = threadRadii(t, z, Lb, 0, n), cap = tipR + (total - z);
      for (let i = 0; i < n; i++) r[i] = Math.min(r[i], cap);
      stud.push(ring(z, r));
    }
    return loftBuild([pointRing(boreTop, n), ...boreRings, ...body, ...stud, pointRing(total, n)], false, !c.leftHand);
  }

  // ---------------------------------------------------------------- Split bolt
  const SplitBolt = (() => {
    const holeSteps = 16, eps = 1e-9;
    function pinDiameter(c, t) {
      if (c.pinDiameter > 0) return c.pinDiameter;
      const base = Math.min(Math.max(0.33 * c.diameter, 1.6), 8);
      return Math.min(base, 2 * (0.55 * t.rMinor - c.pinClearance));
    }
    function plan(c, sk) {
      const t = sk.thread, pinD = pinDiameter(c, t), rho = pinD / 2 + c.pinClearance;
      const none = why => ({ holes: [], rho, depth: 0, pinDiameter: pinD, pinLength: 0, reason: why });
      if (pinD < 1.0 || rho > 0.6 * t.rMinor) return none('The bolt is too thin for pin holes');
      const depth = Math.sqrt(t.rMinor * t.rMinor - rho * rho) - 0.6;
      if (depth < 1.0) return none('The bolt is too thin for pin holes (about M5 or larger is needed)');
      const chamfer = t.rMajor - sk.tipR, lowest = (sk.hasHead ? sk.headHeight : chamfer) + 1.0, highest = sk.total - chamfer - 1.0;
      const lo = lowest + rho, hi = highest - rho;
      if (hi < lo) return none('The bolt is too short for pin holes');
      const partial = c.threadLength < c.length - 1e-9;
      const cands = (hi - lo < 2 * rho + 2.0) ? [(lo + hi) / 2] : [lo + 0.2 * (hi - lo), lo + 0.8 * (hi - lo)];
      const zs = [];
      for (let zp of cands) {
        if (partial && sk.threadStart - rho - 0.5 < zp && zp < sk.threadStart + rho + 0.5) {
          const a = sk.threadStart - rho - 0.5, b = sk.threadStart + rho + 0.5;
          if (a >= lo) zp = a; else if (b <= hi) zp = b; else continue;
        }
        if (zs.length && zp - zs[zs.length - 1] < 2 * rho + 1.0) continue;
        zs.push(zp);
      }
      if (!zs.length) return none('The bolt is too short for pin holes');
      return { holes: zs.map(z => ({ z, rho })), rho, depth, pinDiameter: pinD, pinLength: 2 * depth - 0.5, reason: null };
    }
    function insertRing(rings, z) {
      if (rings.some(r => Math.abs(r.z - z) < eps)) return rings;
      for (let k = 0; k < rings.length - 1; k++) {
        const a = rings[k], b = rings[k + 1];
        if (a.z < z - eps && b.z > z + eps) {
          const u = (z - a.z) / (b.z - a.z);
          const r = a.radii.map((x, i) => (1 - u) * x + u * b.radii[i]);
          const out = rings.slice(); out.splice(k + 1, 0, ring(z, r)); return out;
        }
      }
      return rings;
    }
    function dedupe(m, ids) {
      const out = [];
      for (const i of ids) { if (out.length && Math.abs(m.x(out[out.length - 1]) - m.x(i)) < 1e-12) continue; out.push(i); }
      return out;
    }
    function zipper(m, b0, t0) {
      const b = dedupe(m, b0), t = dedupe(m, t0);
      if (b.length === 1 && t.length === 1) return;
      if (b.length === 1) { for (let j = 0; j < t.length - 1; j++) m.addTriangle(b[0], t[j + 1], t[j]); return; }
      if (t.length === 1) { for (let i = 0; i < b.length - 1; i++) m.addTriangle(b[i], b[i + 1], t[0]); return; }
      const sb = m.x(b[b.length - 1]) - m.x(b[0]), st = m.x(t[t.length - 1]) - m.x(t[0]);
      let i = 0, j = 0;
      while (i < b.length - 1 || j < t.length - 1) {
        let advB;
        if (i === b.length - 1) advB = false; else if (j === t.length - 1) advB = true;
        else advB = (m.x(b[i + 1]) - m.x(b[0])) / sb <= (m.x(t[j + 1]) - m.x(t[0])) / st;
        if (advB) { m.addTriangle(b[i], b[i + 1], t[j]); i++; } else { m.addTriangle(b[i], t[j + 1], t[j]); j++; }
      }
    }
    function half(rings, n, rightHand, flip, holes, depth) {
      const m = n / 2, mesh = new Mesh(), idx = [];
      for (const rg of rings) {
        if (isPoint(rg)) { const v = mesh.addVertex(0, 0, rg.z); idx.push(new Array(m + 1).fill(v)); }
        else {
          const row = [];
          for (let i = 0; i <= m; i++) {
            const r = rg.radii[(i + (flip ? m : 0)) % n], th = theta(i, n);
            row.push(mesh.addVertex(r * Math.cos(th), i === m ? 0 : r * Math.sin(th), rg.z));
          }
          idx.push(row);
        }
      }
      for (let a = 0; a < rings.length - 1; a++) {
        const b = a + 1, asc = rings[b].z >= rings[a].z, diag = (rightHand === asc);
        for (let i = 0; i < m; i++) {
          const j = i + 1, a0 = idx[a][i], a1 = idx[a][j], b0 = idx[b][i], b1 = idx[b][j];
          if (diag) { mesh.addTriangle(a0, a1, b1); mesh.addTriangle(a0, b1, b0); }
          else { mesh.addTriangle(a0, a1, b0); mesh.addTriangle(a1, b1, b0); }
        }
      }
      const levels = [];
      for (let k = 0; k < rings.length; k++) {
        if (levels.length && Math.abs(rings[levels[levels.length - 1][0]].z - rings[k].z) < eps) levels[levels.length - 1].push(k);
        else levels.push([k]);
      }
      const X = i => mesh.x(i);
      function chains(ks) {
        const left = ks.map(k => idx[k][m]), right = ks.map(k => idx[k][0]);
        if (ks.length === 1) { const both = dedupe(mesh, left.concat(right)); return { lower: both, upper: both }; }
        const side = seq => {
          const narrowing = Math.abs(X(seq[seq.length - 1])) <= Math.abs(X(seq[0])) + 1e-12;
          const order = seq.slice().sort((p, q) => X(p) - X(q));
          return narrowing ? { lt: order, ub: [seq[seq.length - 1]] } : { lt: [seq[0]], ub: order };
        };
        const l = side(left), r = side(right);
        return { lower: dedupe(mesh, l.lt.concat(r.lt)), upper: dedupe(mesh, l.ub.concat(r.ub)) };
      }
      const G = levels.length, lower = new Array(G), upper = new Array(G);
      const hl = holes.map(h => ({ zp: h.z, rho: h.rho, poles: new Map(), sides: new Map() }));
      for (let g = 0; g < G; g++) {
        const ks = levels[g], z = rings[ks[0]].z, ch = chains(ks), lo = ch.lower;
        lower[g] = [lo]; upper[g] = [ch.upper];
        for (const h of hl) {
          const zp = h.zp, rh = h.rho;
          if (z < zp - rh - eps || z > zp + rh + eps) continue;
          if (lo.length !== 2) continue;
          if (Math.abs(z - (zp - rh)) < eps) {
            const p = mesh.addVertex(0, 0, z); h.poles.set(g, p);
            lower[g] = [[lo[0], p, lo[1]]]; upper[g] = [[lo[0], p], [p, lo[1]]];
          } else if (Math.abs(z - (zp + rh)) < eps) {
            const p = mesh.addVertex(0, 0, z); h.poles.set(g, p);
            lower[g] = [[lo[0], p], [p, lo[1]]]; upper[g] = [[lo[0], p, lo[1]]];
          } else {
            const hx = Math.sqrt(Math.max(0, rh * rh - (z - zp) * (z - zp)));
            const L = mesh.addVertex(-hx, 0, z), R = mesh.addVertex(hx, 0, z);
            h.sides.set(g, { left: L, right: R });
            lower[g] = [[lo[0], L], [R, lo[1]]]; upper[g] = lower[g];
          }
        }
      }
      for (let g = 1; g < G; g++) {
        const B = upper[g - 1], T = lower[g], cnt = Math.min(B.length, T.length);
        for (let q = 0; q < cnt; q++) zipper(mesh, B[q], T[q]);
      }
      for (const h of hl) {
        const keys = [...h.poles.keys()]; if (!keys.length) continue;
        const g0 = Math.min(...keys), g1 = Math.max(...keys); if (g0 === g1) continue;
        const cycle = [h.poles.get(g0)], mids = [...h.sides.keys()].sort((a, b) => a - b);
        for (const g of mids) cycle.push(h.sides.get(g).right);
        cycle.push(h.poles.get(g1));
        for (let q = mids.length - 1; q >= 0; q--) cycle.push(h.sides.get(mids[q]).left);
        const deep = cycle.map(v => mesh.addVertex(mesh.x(v), depth, mesh.z(v)));
        const C = mesh.addVertex(0, depth, h.zp), K = cycle.length;
        for (let q = 0; q < K; q++) {
          const q2 = (q + 1) % K;
          mesh.addTriangle(cycle[q], cycle[q2], deep[q2]); mesh.addTriangle(cycle[q], deep[q2], deep[q]);
          mesh.addTriangle(C, deep[q], deep[q2]);
        }
      }
      return mesh;
    }
    function pin(diameter, length) {
      const r = diameter / 2, ch = Math.min(0.3, r / 2);
      const rings = [pointRing(0), ring(0, circle(r - ch)), ring(ch, circle(r)), ring(length - ch, circle(r)), ring(length, circle(r - ch)), pointRing(length)];
      const m = loftBuild(rings, false, true), b = m.bounds();
      return m.translated(-b.min[0], -b.min[1], 0);
    }
    function build(c) {
      const sk = boltSkeleton(c), n = sk.layout.n, pl = plan(c, sk);
      let rings = sk.rings;
      for (const h of pl.holes) for (let k = 0; k <= holeSteps; k++) rings = insertRing(rings, h.z + h.rho * Math.cos(PI * k / holeSteps));
      const right = !c.leftHand;
      const a = half(rings, n, right, false, pl.holes, pl.depth), b = half(rings, n, right, true, pl.holes, pl.depth);
      const pose = m => { const t = m.mapped((x, y, z) => [z, x, y]), bb = t.bounds(); return t.translated(-bb.min[0], -bb.min[1], 0); };
      const parts = [{ name: 'Half A', mesh: pose(a) }, { name: 'Half B', mesh: pose(b) }];
      pl.holes.forEach((_, i) => parts.push({ name: 'Pin ' + (i + 1), mesh: pin(pl.pinDiameter, pl.pinLength) }));
      return parts;
    }
    function merged(parts, gap = 3) {
      const out = new Mesh(); let y = 0, pinX = 0, pinRowY = 0, inPins = false;
      for (const p of parts) {
        const bb = p.mesh.bounds(); if (!bb) continue;
        if (p.name.startsWith('Pin')) {
          if (!inPins) { inPins = true; pinRowY = y; }
          out.append(p.mesh, pinX, pinRowY, 0); pinX += (bb.max[0] - bb.min[0]) + gap;
        } else { out.append(p.mesh, 0, y, 0); y += (bb.max[1] - bb.min[1]) + gap; }
      }
      return out;
    }
    return { plan, build, merged, pinDiameter };
  })();

  // ---------------------------------------------------------------- Fastener (sanitize, generate, warnings)
  function sanitized(config) {
    const c = Object.assign({}, config);
    c.diameter = clamp(c.diameter, 1.0, 80);
    c.pitch = clamp(c.pitch, 0.2, c.diameter * 0.5);
    c.clearance = clamp(c.clearance, 0, 1);
    const t = threadSpec(c.diameter, c.pitch);
    c.length = clamp(c.length, Math.max(c.pitch * 2, 1), 400);
    c.threadLength = clamp(c.threadLength, c.pitch, c.length);
    c.headHeight = clamp(c.headHeight, 1.0, 80);
    c.knurlCount = Math.min(Math.max(Math.round(c.knurlCount), 6), 64);
    c.knurlDepth = clamp(c.knurlDepth, 0.1, Math.min(3, 0.4 * c.headHeight));
    switch (c.head) {
      case 'Socket cap': case 'Button': case 'Pan': case 'Countersunk': case 'Carriage': c.headDiameter = clamp(c.headDiameter, c.diameter + 2, 200); break;
      case 'Knurled thumb': c.headDiameter = clamp(c.headDiameter, c.diameter + 2 + 2 * c.knurlDepth, 200); break;
      case 'Wing': {
        c.headDiameter = clamp(c.headDiameter, c.diameter + 6, 300);
        const hub = HeadGeo.hubRadius(c, t.rMajor); c.wingThickness = clamp(c.wingThickness, 1.2, 2 * hub); break;
      }
      case 'T-bolt':
        c.headDiameter = clamp(c.headDiameter, c.diameter + 3, 200);
        c.headWidth = clamp(c.headWidth > 0 ? c.headWidth : 0.6 * c.headDiameter, c.diameter + 1.5, c.headDiameter); break;
      case 'Eye ring':
        c.headDiameter = clamp(c.headDiameter, 2.4 * c.diameter, 200);
        c.headHeight = clamp(c.headHeight, Math.max(1.0, 0.6 * c.diameter), 0.6 * c.headDiameter); break;
      default: c.headDiameter = clamp(c.headDiameter, c.diameter + 1, 200);
    }
    c.flatCut = clamp(c.flatCut, 0.1, 0.35 * t.rMajor);
    c.neckHeight = clamp(c.neckHeight, 0.5, 40);
    c.taper = clamp(c.taper, 0, 0.4 * t.rMinor);
    if (supportsDrive(c.head) && c.drive !== 'None') {
      const tipR = Math.max(0.2, t.rMinor - 0.1 * t.pitch), topR = HeadGeo.topRadius(c, tipR);
      const maxS = Drives.maxSize(c.drive, topR, HeadGeo.driveMargin(c.head));
      c.driveSize = clamp(c.driveSize, 0, maxS);
      const ext = Drives.extent(c.drive, c.driveSize, topR);
      c.driveDepth = clamp(c.driveDepth, 0, Math.max(0, HeadGeo.maxDepth(c, ext, t.rMajor)));
    }
    const maxHole = 2 * (t.rMinor - 0.1 * t.pitch - 0.3);
    c.holeDiameter = clamp(c.holeDiameter, 0, Math.max(0, maxHole));
    const active = activeDrive(c);
    if (active !== 'None') c.holeDiameter = Math.min(c.holeDiameter, 2 * (Drives.inradius(active, c.driveSize) - 0.4));
    if (c.holeDiameter < 0.4) c.holeDiameter = 0;
    c.pinClearance = clamp(c.pinClearance, 0.05, 0.5);
    if (c.pinDiameter > 0) c.pinDiameter = clamp(c.pinDiameter, 1.0, Math.max(1.0, 2 * (0.55 * t.rMinor - c.pinClearance)));
    if (c.head === 'Eye ring') { c.printMode = 'Flat'; c.splitBolt = false; c.holeDiameter = 0; }
    if (c.splitBolt) { c.drive = 'None'; c.holeDiameter = 0; c.printMode = 'Upright'; c.taper = 0; }

    const rBore = t.rMajor + c.clearance;
    c.nutHeight = clamp(c.nutHeight, 0.8, 120);
    c.nutKnurlCount = Math.min(Math.max(Math.round(c.nutKnurlCount), 6), 64);
    c.nutKnurlDepth = clamp(c.nutKnurlDepth, 0.1, Math.min(3, 0.3 * c.nutHeight));
    c.nutStarPoints = Math.min(Math.max(Math.round(c.nutStarPoints), 3), 12);
    const minAF = c.diameter + 2 * c.clearance + 1.4;
    switch (c.nut) {
      case 'Hex': case 'Thin (jam)': case 'Lock (prevailing)': case 'Square': c.nutAF = clamp(c.nutAF, minAF, 250); break;
      case 'Flange':
        c.nutAF = clamp(c.nutAF, minAF, 250); c.nutFlangeD = clamp(c.nutFlangeD, c.nutAF * 1.1547 + 1, 400);
        c.nutFlangeT = clamp(c.nutFlangeT, 0.8, Math.max(0.8, c.nutHeight - 1.0)); break;
      case 'Cap (acorn)': c.nutHeight = Math.max(c.nutHeight, 3); c.nutAF = clamp(c.nutAF, c.diameter + 2 * c.clearance + 2.0, 250); break;
      case 'Wing':
        c.nutAF = clamp(c.nutAF, c.diameter + 2 * c.clearance + 8, 400);
        c.nutWingThickness = clamp(c.nutWingThickness, 1.2, 2 * NutGeo.hubRadius(c, rBore)); break;
      case 'Knurled thumb': c.nutAF = clamp(c.nutAF, c.diameter + 2 * c.clearance + 2.4 + 2 * c.nutKnurlDepth, 300); break;
      case 'Star knob':
        c.nutAF = clamp(c.nutAF, 2 * (rBore + 1.7), 300);
        c.nutStarDepth = clamp(c.nutStarDepth, 0.1, Math.max(0.1, c.nutAF / 2 - rBore - 1.2)); break;
    }
    if (c.kind === 'Fit coupon') { c.fitFrom = clamp(+c.fitFrom || 0.15, 0.05, 0.7); c.couponWidth = clamp(+c.couponWidth || 240, 40, 1000); }
    c.standoffAF = clamp(c.standoffAF, c.diameter + 2 * c.clearance + 2.0, 250);
    c.standoffLength = clamp(c.standoffLength, 3, 200);
    c.standoffStud = clamp(c.standoffStud, Math.max(2, 2 * c.pitch), 100);
    c.standoffBore = clamp(c.standoffBore, 0, Math.max(0, c.standoffLength - 1.5));
    c.washerInner = clamp(c.washerInner, 0.5, 200);
    c.washerOuter = clamp(c.washerOuter, c.washerInner + 0.8, 400);
    c.washerThickness = clamp(c.washerThickness, 0.2, 50);
    c.washerChamfer = clamp(c.washerChamfer, 0, Math.min(c.washerThickness / 2, (c.washerOuter - c.washerInner) / 2));
    return c;
  }
  function generate(config) {
    const c = sanitized(config);
    if (c.kind === 'Bolt') return c.splitBolt ? SplitBolt.merged(SplitBolt.build(c)) : buildBolt(c);
    if (c.kind === 'Nut') return buildNut(c);
    if (c.kind === 'Standoff') return buildStandoff(c);
    if (c.kind === 'Fit coupon') return mergedRows(couponParts(c));
    return buildWasher(c);
  }
  function generateParts(config) {
    const c = sanitized(config);
    if (c.kind === 'Bolt' && c.splitBolt) return SplitBolt.build(c);
    if (c.kind === 'Fit coupon') return couponParts(c);
    return [{ name: 'Part', mesh: generate(config) }];
  }
  const fmt = x => String(Math.round(x * 1000) / 1000);
  function warnings(config) {
    const c = sanitized(config), w = [];
    const note = (name, a, b) => { if (Math.abs(a - b) > 1e-6) w.push(`${name} adjusted ${fmt(a)} → ${fmt(b)} mm to keep the part valid`); };
    if (config.kind === 'Bolt') {
      note('Diameter', config.diameter, c.diameter); note('Pitch', config.pitch, c.pitch);
      note('Length', config.length, c.length); note('Thread length', config.threadLength, c.threadLength);
      note('Head size', config.headDiameter, c.headDiameter); note('Head height', config.headHeight, c.headHeight);
      if (supportsDrive(config.head) && config.drive !== 'None') {
        note('Drive size', config.driveSize, c.driveSize); note('Drive depth', config.driveDepth, c.driveDepth);
        if (config.drive === 'Slot') w.push('Slots are blind (they stop 0.6 mm short of the edge), so the head stays in one piece');
      }
      if (config.head === 'Knurled thumb') {
        note('Knurl depth', config.knurlDepth, c.knurlDepth);
        if (config.knurlCount !== c.knurlCount) w.push(`Knurl count adjusted ${config.knurlCount} → ${c.knurlCount}`);
      }
      if (config.head === 'Wing') note('Wing thickness', config.wingThickness, c.wingThickness);
      if (c.splitBolt) {
        w.push('Split bolt: the drive recess, center hole and flat print mode are left out. The pins take their place.');
        const p = SplitBolt.plan(c, boltSkeleton(c));
        if (p.reason) w.push(`${p.reason}: the halves are made without pin holes or pins.`);
        else if (p.holes.length === 1) w.push('The bolt is short, so only one pin hole fits.');
        note('Pin diameter', config.pinDiameter, c.pinDiameter);
      } else note('Hole', config.holeDiameter, c.holeDiameter);
      if (c.printMode === 'Flat') {
        note('Flat cut depth', config.flatCut, c.flatCut);
        const h = flatDistance(c);
        if (h !== null) {
          const t = threadSpec(c.diameter, c.pitch);
          if (h >= t.rMajor - 0.02) w.push('The flat cannot reach the shaft because the drive or hole needs the room. The bolt would rest on the head only. Use a hex head, a smaller drive or a smaller hole.');
          else if (h < t.rMinor) w.push('The flat is cut below the thread root, so the core is thinner on that side.');
        }
      }
      const seg = boltSegments(c);
      if ((c.threadLength / (c.pitch / seg)) * seg * 2 > 1500000) w.push('Very fine pitch on a long thread: large mesh, slow preview and a big STL file');
    } else if (config.kind === 'Nut') {
      note('Diameter', config.diameter, c.diameter); note('Pitch', config.pitch, c.pitch);
      note(nutSizeLabel(config.nut), config.nutAF, c.nutAF); note('Height', config.nutHeight, c.nutHeight);
      if (config.nut === 'Flange') { note('Flange diameter', config.nutFlangeD, c.nutFlangeD); note('Flange thickness', config.nutFlangeT, c.nutFlangeT); }
      if (config.nut === 'Wing') note('Wing thickness', config.nutWingThickness, c.nutWingThickness);
      if (config.nut === 'Knurled thumb') note('Knurl depth', config.nutKnurlDepth, c.nutKnurlDepth);
      if (config.nut === 'Star knob') note('Star depth', config.nutStarDepth, c.nutStarDepth);
      if (c.nutHeight < c.pitch * 2) w.push('Nut is thinner than two thread pitches; it may strip easily');
    } else if (config.kind === 'Standoff') {
      note('Diameter', config.diameter, c.diameter); note('Pitch', config.pitch, c.pitch);
      note(c.standoffBody === 'Hex' ? 'Across flats' : 'Body diameter', config.standoffAF, c.standoffAF);
      note('Body length', config.standoffLength, c.standoffLength);
      if (c.standoffStyle === 'Male-Female') { note('Stud length', config.standoffStud, c.standoffStud); w.push('Standoff prints with the threaded hole on the bed and the stud pointing up.'); }
      else w.push('Coupling: the thread runs through the whole body. Screw a stud or threaded rod into each end.');
    } else {
      note('Inner diameter', config.washerInner, c.washerInner); note('Outer diameter', config.washerOuter, c.washerOuter);
      note('Thickness', config.washerThickness, c.washerThickness); note('Chamfer', config.washerChamfer, c.washerChamfer);
    }
    if (config.kind === 'Bolt' && c.head === 'Eye ring') w.push('Eye bolt prints flat. The ring is a separate overlapping shape that your slicer merges with the shank.');
    if (config.kind !== 'Washer') {
      if (c.clearance < 0.15) w.push('Clearance below 0.15 mm will likely fuse bolt and nut when printed. Print the clearance test.');
      else if (c.clearance < 0.25) w.push('Clearance under 0.25 mm may be snug on FDM printers. Print the clearance test to find your value.');
      else if (c.clearance > 0.65) w.push('Clearance above 0.65 mm will likely make the nut loose.');
      if (c.pitch < 1 && c.clearance < 0.25) w.push('Fine pitch threads need more clearance on FDM printers (try 0.3 mm or more).');
    }
    if (config.kind === 'Bolt' && !c.splitBolt && c.printMode === 'Upright' && c.length / c.diameter > 8) w.push('Long thin bolt printed upright: layers can snap under bending. Try Flat print mode for strength.');
    if (config.kind === 'Bolt' && c.threadLength < 0.8 * c.diameter) w.push('Thread is shorter than 0.8 x the diameter, so a nut will have little to grip.');
    if (config.kind === 'Bolt' && c.taper > 0) w.push('Tip taper makes the thread thinner toward the tip; a nut may be loose there.');
    if (config.kind === 'Nut' && config.nut !== 'Thin (jam)' && c.nutHeight < 0.8 * c.diameter) w.push('Nut height is under 0.8 x the diameter, so it engages few threads and may strip.');
    if (config.kind === 'Bolt' && c.head === 'Carriage') w.push('Carriage bolt: the length does not include the square neck under the head.');
    return w;
  }
  // Clearance test print: one bolt, plus a coupon of 7 nuts on a bar with the clearance printed next to each ("55" = 0.55 mm).
  const FIT_STARTS = [0.15, 0.35];
  const fitClearances = from => Array.from({ length: 7 }, (_, i) => Math.round((from + 0.05 * i) * 100) / 100);
  const fitStartFor = clearance => clearance >= 0.4 ? 0.35 : 0.15;
  function boxMesh(x0, y0, z0, x1, y1, z1) {
    const m = new Mesh(), v = [];
    for (const z of [z0, z1]) v.push(m.addVertex(x0, y0, z), m.addVertex(x1, y0, z), m.addVertex(x1, y1, z), m.addVertex(x0, y1, z));
    const quad = (a, b, c, d) => { m.addTriangle(v[a], v[b], v[c]); m.addTriangle(v[a], v[c], v[d]); };
    quad(3, 2, 1, 0); quad(4, 5, 6, 7); quad(0, 1, 5, 4); quad(1, 2, 6, 5); quad(2, 3, 7, 6); quad(3, 0, 4, 7);
    return m;
  }
  // Seven-segment digits made of bars at least 0.8 mm wide, so a 0.4 mm nozzle prints them. Origin: bottom left.
  const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  const DIGIT = { w: 3, h: 5, t: 0.8, gap: 1 };
  function digitMesh(ch, x, y, z0, z1) {
    const { w, h, t } = DIGIT, mid = (h - t) / 2, m = new Mesh();
    const bar = { a: [0, h - t, w, h], g: [0, mid, w, mid + t], d: [0, 0, w, t], f: [0, mid, t, h], b: [w - t, mid, w, h], e: [0, 0, t, mid + t], c: [w - t, 0, w, mid + t] };
    for (const k of SEGMENTS[ch]) { const b = bar[k]; m.append(boxMesh(x + b[0], y + b[1], z0, x + b[2], y + b[3], z1)); }
    return m;
  }
  function couponParts(c) {
    const s = nearestMetric(c.diameter), k = c.diameter / s.d, values = fitClearances(c.fitFrom), maxClr = values[values.length - 1];
    const af = Math.max(s.hexAF * k, c.diameter + 2 * maxClr + 2.4), H = Math.max(c.pitch * 3, Math.min(s.nutM * k, 0.9 * c.diameter));
    const labelW = 2 * DIGIT.w + DIGIT.gap, pitch = Math.max(af / Math.cos(PI / 6) + 2, labelW + 2.5), barT = Math.min(H, 2.4), barD = DIGIT.h + 2;
    const perRow = Math.max(1, Math.min(values.length, Math.floor(c.couponWidth / pitch))), rows = Math.ceil(values.length / perRow), each = Math.ceil(values.length / rows);
    const parts = [];
    for (let r = 0; r < rows; r++) {
      const row = values.slice(r * each, (r + 1) * each), m = new Mesh();
      // The bar reaches 0.25 mm into the nut walls (the thinnest wall is 0.3 mm), so the slicer joins them and the thread stays clear.
      m.append(boxMesh(0, 0, 0, row.length * pitch, barD + 0.25, barT));
      row.forEach((clr, i) => {
        const nut = sanitized(Object.assign({}, c, { kind: 'Nut', nut: 'Hex', clearance: clr, nutAF: af, nutHeight: H, nutChamfer: false, flatBottom: true, smoothHex: false }));
        const cx = (i + 0.5) * pitch; m.append(buildNut(nut), cx, barD + af / 2, 0);
        String(Math.round(clr * 100)).padStart(2, '0').split('').forEach((ch, j) => m.append(digitMesh(ch, cx - labelW / 2 + j * (DIGIT.w + DIGIT.gap), 1, barT - 0.2, barT + 0.6)));
      });
      parts.push({ name: rows > 1 ? 'Row ' + (r + 1) : 'Part', mesh: m });
    }
    return parts;
  }
  function mergedRows(parts) {
    const out = new Mesh(); let y = 0;
    for (const p of parts) { out.append(p.mesh, 0, y, 0); const b = p.mesh.bounds(); y += b.max[1] - b.min[1] + 4; }
    return out;
  }
  function fitTestItems(config, from, width) {
    const base = Object.assign(defaultConfig(), config), s = nearestMetric(base.diameter);
    const start = from == null ? fitStartFor(base.clearance) : from, values = fitClearances(start);
    const bolt = Object.assign({}, base, { kind: 'Bolt', head: 'Hex', splitBolt: false, printMode: 'Upright', holeDiameter: 0, taper: 0, threadRunout: false });
    bolt.drive = 'None'; bolt.headDiameter = s.hexAF * base.diameter / s.d; bolt.headHeight = Math.max(2, s.hexK * base.diameter / s.d);
    bolt.length = Math.max(10, 3 * base.diameter); bolt.threadLength = bolt.length;
    const coupon = Object.assign({}, base, { kind: 'Fit coupon', fitFrom: start, couponWidth: width || 240 });
    return [{ label: 'Fit test bolt', count: 1, config: bolt }, { label: `Fit test nuts ${values[0].toFixed(2)} to ${values[6].toFixed(2)}`, count: 1, config: coupon }];
  }
  function setItems(cfg) {
    const base = Object.assign(defaultConfig(), cfg), s = nearestMetric(base.diameter);
    const bolt = Object.assign({}, base, { kind: 'Bolt' });
    const nut = Object.assign({}, base, { kind: 'Nut', nut: 'Hex' }); applyNutDefaults(nut, s);
    nut.nutAF = s.hexAF * base.diameter / s.d; nut.nutHeight = s.nutM * base.diameter / s.d;
    const wash = Object.assign({}, base, { kind: 'Washer', washerSize: 'Normal' }); applyWasher(wash);
    return [{ label: 'Bolt', count: 1, config: bolt }, { label: 'Nut', count: 1, config: nut }, { label: 'Washer', count: 1, config: wash }];
  }
  function generateAll(config) { return { parts: generateParts(config), warnings: warnings(config) }; }
  function suggestedFileName(config) {
    const c = sanitized(config), size = `M${fmt(c.diameter)}x${fmt(c.pitch)}`, hand = c.leftHand ? '-LH' : '';
    if (c.kind === 'Bolt') {
      const head = c.head.toLowerCase().replace(/ /g, '-');
      const mode = c.splitBolt ? '-split' : (c.printMode === 'Flat' ? '-flat' : '');
      return `${size}${hand}-${head}-bolt-${fmt(c.length)}mm${mode}`;
    }
    if (c.kind === 'Standoff') return `${size}${hand}-${c.standoffStyle === 'Female-Female' ? 'coupling' : 'standoff'}-${c.standoffBody.toLowerCase()}-${fmt(c.standoffLength)}mm`;
    if (c.kind === 'Nut') return `${size}${hand}-${c.nut.toLowerCase().replace(/ /g, '-').replace(/[()]/g, '')}-nut`;
    return `washer${c.washerShape === 'Square' ? '-square' : ''}-${fmt(c.washerInner)}x${fmt(c.washerOuter)}x${fmt(c.washerThickness)}`;
  }

  // ---------------------------------------------------------------- Plate
  const Plate = (() => {
    const maxParts = 10;
    const defaults = () => ({ width: 256, depth: 256, gap: 4 });
    function arrange(sizes, s) {
      const margin = s.gap / 2, items = [];
      sizes.forEach((z, i) => { if (z.w >= z.h) items.push({ index: i, w: z.w, h: z.h, rotated: false }); else items.push({ index: i, w: z.h, h: z.w, rotated: true }); });
      items.sort((a, b) => a.h !== b.h ? b.h - a.h : b.w - a.w);
      const slots = sizes.map(() => ({ x: 0, y: 0, w: 0, h: 0, rotated: false }));
      let cx = margin, cy = margin, rowH = 0, fits = true;
      for (const it of items) {
        if (cx + it.w + margin > s.width + 1e-9 && cx > margin + 1e-9) { cy += rowH + s.gap; cx = margin; rowH = 0; }
        slots[it.index] = { x: cx, y: cy, w: it.w, h: it.h, rotated: it.rotated };
        if (cx + it.w + margin > s.width + 1e-9 || cy + it.h + margin > s.depth + 1e-9) fits = false;
        cx += it.w + s.gap; rowH = Math.max(rowH, it.h);
      }
      return { slots, fits };
    }
    function build(parts, settings) {
      const sizes = parts.map(p => { const b = p.mesh.bounds(); return b ? { w: b.max[0] - b.min[0], h: b.max[1] - b.min[1] } : { w: 0, h: 0 }; });
      const { slots, fits } = arrange(sizes, settings), placed = [];
      parts.forEach((p, i) => {
        const slot = slots[i], turned = slot.rotated ? p.mesh.rotatedZ90() : p.mesh, b = turned.bounds(); if (!b) return;
        placed.push({ name: p.name, x: slot.x, y: slot.y, width: slot.w, depth: slot.h, rotated: slot.rotated, mesh: turned.translated(slot.x - b.min[0], slot.y - b.min[1], 0) });
      });
      return { parts: placed, fits };
    }
    function merged(b) { const m = new Mesh(); for (const p of b.parts) m.append(p.mesh); return m; }
    return { maxParts, defaults, arrange, build, merged };
  })();

  // ---------------------------------------------------------------- Strength estimate and slicer hints
  // Rough only: tensile stress area x layer strength x 0.5 (voids, thread notch). Upright prints pull across layers (weak, Z); flat prints pull along them (XY).
  function strength(config, material) {
    const c = sanitized(config), m = MATERIALS[material] || MATERIALS['PLA+'];
    if (c.kind !== 'Bolt') return null;
    const as = PI / 4 * Math.pow(Math.max(0.5, c.diameter - 0.9382 * c.pitch), 2);
    const upright = c.printMode === 'Upright' && !c.splitBolt && c.head !== 'Eye ring';
    const mpa = upright ? m.sz : m.sxy, newtons = as * mpa * 0.5;
    return { area: as, mpa, newtons, kg: newtons / 9.81, safe: newtons / 3 / 9.81, upright,
      text: `about ${Math.round(newtons)} N (${Math.round(newtons / 9.81)} kg) breaking pull, so keep loads under ${Math.round(newtons / 3 / 9.81)} kg · ${upright ? 'upright: weakest between layers' : 'printed flat: along the layers'}` };
  }
  function slicerHints(config) {
    const c = sanitized(config), h = [];
    const walls = 'Use 4 or more walls and 3 or more top and bottom layers so the thread is solid, and 15 to 40% infill.';
    if (c.kind === 'Bolt') {
      if (c.head === 'Eye ring') { h.push('Prints flat on its side with no supports. Use 5 or more walls; the ring is the weak spot.', 'The ring and the shank are separate overlapping shells. Slicers merge them; in Bambu Studio keep them as one object.'); }
      else if (c.splitBolt) h.push('Print both halves cut-face down and the pins standing up, the way they are exported. Pins need 100% infill. Use 4 or more walls.');
      else if (c.printMode === 'Flat') h.push('Lies on its flat side: no supports. Use 4 or more walls. Layers run along the bolt, which makes it stronger in pull than upright.');
      else h.push(c.head === 'Hex' || c.head === 'Square head' ? 'Prints head-down with no supports. The head corners are chamfered for a clean first layer.' : 'Prints head-down with no supports.', 'Prints upright, so strength across layers is lower. Prefer a flat print for heavy loads.');
      h.push(walls, 'Layer height 0.12 to 0.16 mm gives smoother threads than 0.2 mm. Turn off "ironing" and "fuzzy skin". Make sure Elephant foot compensation is off or small.');
    } else if (c.kind === 'Nut') h.push('Prints flat with the thread axis vertical: no supports. Layer height 0.12 to 0.16 mm for a smooth thread. Use 4 or more walls.', 'If it grips, raise the nut clearance or print the clearance test. Do not use "horizontal hole compensation" unless you also lower the clearance.');
    else if (c.kind === 'Standoff') h.push(c.standoffStyle === 'Female-Female' ? 'Prints on its end, thread vertical, no supports. Use 4 or more walls.' : 'Prints with the threaded hole on the bed and the stud pointing up: no supports. Use 4 or more walls.', 'The inner thread gets a lead-in so it starts easily. Layer height 0.12 to 0.16 mm.');
    else h.push('Prints flat, no supports. 2 or more walls are enough.');
    h.push('Bambu Studio: import the 3MF, the part names and size are already set. Use Standard (not Tree) supports only if you changed the orientation.');
    return h;
  }

  // Print tips shown with a download: layer height, orientation and supports for one part, or for every part on the plate.
  function partTips(config) {
    const c = sanitized(config), coarse = c.kind === 'Washer', p = c.pitch;
    const layer = coarse ? 0.2 : p < 0.8 ? 0.12 : p <= 1.5 ? 0.16 : 0.2;
    let name = c.kind, pose = 'flat on the bed, as exported', supports = 'None.';
    if (c.kind === 'Bolt') {
      const tall = c.length / c.diameter > 4 ? ' Add a brim, because it is tall and thin.' : '';
      if (c.splitBolt) { name = 'Split bolt'; pose = 'halves with the cut face down, pins standing up, as exported'; supports = 'None. Add a brim to the pins if they come loose.'; }
      else if (c.head === 'Eye ring') { name = 'Eye bolt'; pose = 'on its side, as exported'; supports = 'None inside the ring. Add a brim, because the ring touches the bed on a thin line.'; }
      else if (c.printMode === 'Flat') { name = 'Flat bolt'; pose = 'on its flat side, as exported'; }
      else if (c.head === 'Threaded rod' || c.head === 'Set screw') { name = c.head; pose = 'standing on its end, as exported'; supports = 'None.' + tall; }
      else if (c.head === 'Carriage') { name = 'Carriage bolt'; pose = 'dome down, as exported'; supports = 'The rounded dome touches the bed in a small circle. Add a brim, and supports from the bed only if the dome looks rough.' + (tall ? ' Or use Flat print mode.' : ''); }
      else { pose = 'head down, as exported'; supports = 'None.' + tall; }
    } else if (c.kind === 'Nut') {
      if (c.nut === 'Cap (acorn)') { name = 'Cap nut'; pose = 'open end down, as exported'; supports = 'None. Turn off supports inside the thread; the dome closes by itself.'; }
      else supports = 'None. Never put supports inside the thread.';
    } else if (c.kind === 'Standoff') {
      const ff = c.standoffStyle === 'Female-Female'; name = ff ? 'Coupling' : 'Standoff';
      pose = ff ? 'standing on its end, as exported' : 'threaded hole down, stud up, as exported'; supports = 'None. Never put supports inside the thread.';
    } else if (c.kind === 'Fit coupon') { name = 'Test nuts'; pose = 'numbers facing up, as exported'; supports = 'None. Never put supports inside the thread.'; }
    return { name, layer, pose, supports };
  }
  function printTips(configs, material) {
    const seen = new Map(); for (const t of configs.map(partTips)) seen.set(t.name + t.pose + t.supports, t);
    const parts = [...seen.values()]; if (!parts.length) return [];
    const join = k => [...new Set(parts.map(t => t[k]))].length === 1 ? parts[0][k] : parts.map(t => `${t.name}: ${t[k]}`).join(k === 'pose' ? '; ' : ' ');
    const cap = s => s[0].toUpperCase() + s.slice(1);
    if (material === 'Resin') return [['Layer height', '0.05 mm'], ['Orientation', 'Tilt the part about 30 to 45 degrees in your resin slicer.'], ['Supports', 'Add them in your resin slicer, and keep them off the threads.']];
    const layer = Math.min(...parts.map(t => t.layer));
    return [['Layer height', layer === 0.2 ? '0.2 mm' : layer === 0.16 ? '0.12 to 0.16 mm, for smooth threads' : '0.12 mm or finer, because the thread is small'], ['Orientation', cap(join('pose')) + '.'], ['Supports', join('supports')],
      ['Walls', configs.every(c => c.kind === 'Washer') ? '2 or more' : '4 or more, so the threads are solid']];
  }

  // ---------------------------------------------------------------- ZIP + 3MF
  const crcTable = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[i] = c >>> 0; } return t; })();
  function crc32(data) { let c = 0xFFFFFFFF; for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {
    const enc = new TextEncoder(), chunks = [], central = [];
    let offset = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = Uint8Array.from([...u32(0x04034B50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0)]);
      chunks.push(lh, name, f.data);
      central.push(Uint8Array.from([...u32(0x02014B50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(size), ...u32(size), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
      offset += lh.length + name.length + size;
    }
    let cdSize = 0; for (const c of central) cdSize += c.length;
    const end = Uint8Array.from([...u32(0x06054B50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
    const all = [...chunks, ...central, end]; let total = 0; for (const a of all) total += a.length;
    const out = new Uint8Array(total); let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }
  function threeMF(parts, colorHex, meta) {
    meta = meta || {};
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const num = v => { let s = v.toFixed(4); if (s === '-0.0000') s = '0.0000'; return s; };
    const xml = [];
    xml.push(`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n <metadata name="Application">BoltForge ${VERSION}</metadata>\n <metadata name="Title">${esc(meta.title || (parts[0] && parts[0].name) || 'BoltForge part')}</metadata>\n <metadata name="Description">${esc(meta.description || '')}</metadata>\n <metadata name="Designer">BoltForge</metadata>\n <resources>\n`);
    let pid = ''; let hex = colorHex || ''; if (hex.startsWith('#')) hex = hex.slice(1);
    if (/^[0-9a-fA-F]{6}$/.test(hex)) { xml.push(`  <basematerials id="1"><base name="Part" displaycolor="#${hex.toUpperCase()}"/></basematerials>\n`); pid = ' pid="1" pindex="0"'; }
    parts.forEach((p, i) => {
      xml.push(`  <object id="${i + 2}" name="${esc(p.name)}" type="model"${pid}>\n   <mesh>\n    <vertices>\n`);
      const v = p.mesh.v; for (let k = 0; k < v.length; k += 3) xml.push(`     <vertex x="${num(v[k])}" y="${num(v[k + 1])}" z="${num(v[k + 2])}"/>\n`);
      xml.push('    </vertices>\n    <triangles>\n');
      const t = p.mesh.idx; for (let k = 0; k + 2 < t.length; k += 3) xml.push(`     <triangle v1="${t[k]}" v2="${t[k + 1]}" v3="${t[k + 2]}"/>\n`);
      xml.push('    </triangles>\n   </mesh>\n  </object>\n');
    });
    xml.push(' </resources>\n <build>\n'); parts.forEach((_, i) => xml.push(`  <item objectid="${i + 2}"/>\n`)); xml.push(' </build>\n</model>\n');
    const enc = new TextEncoder();
    const types = '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
    const rels = '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
    return zipStore([{ name: '[Content_Types].xml', data: enc.encode(types) }, { name: '_rels/.rels', data: enc.encode(rels) }, { name: '3D/3dmodel.model', data: enc.encode(xml.join('')) }]);
  }

  // ---------------------------------------------------------------- Presets (same JSON as the Mac app)
  function presetJSON(p) {
    return JSON.stringify({
      format: 'BoltForgePreset', version: 1, name: p.name, config: p.config, system: p.system, sizeName: p.sizeName, fine: p.fine,
      partialThread: p.partialThread, colorHex: p.colorHex,
      plate: p.plate.map(i => ({ label: i.label, count: i.count, config: i.config })), plateSettings: p.plateSettings,
    }, null, 2);
  }
  function loadPreset(text) {
    let root; try { root = JSON.parse(text); } catch (e) { throw new Error('This file is not a BoltForge preset.'); }
    if (!root || root.format !== 'BoltForgePreset') throw new Error('This file is not a BoltForge preset.');
    const cfg = o => Object.assign(defaultConfig(), o || {});
    return {
      name: root.name || 'Preset', config: cfg(root.config), system: root.system || 'Metric', sizeName: root.sizeName || 'M8',
      fine: !!root.fine, partialThread: !!root.partialThread, colorHex: root.colorHex || '#C7CCD6',
      plate: (root.plate || []).map(i => ({ label: i.label || 'Part', count: Math.max(1, i.count | 0 || 1), config: cfg(i.config) })),
      plateSettings: Object.assign(Plate.defaults(), root.plateSettings || {}),
    };
  }

  return {
    VERSION, MATERIALS, strength, slicerHints, printTips, setItems, fitTestItems, generateAll, FIT_STARTS, fitClearances, fitStartFor, Mesh, PROFILE, HEADS, DRIVES, NUTS, metric, imperial, nearestMetric, defaultConfig, applyStandard, applyHeadDefaults, applyDriveDefaults,
    applyNutDefaults, applyWasher, supportsDrive, driveSizeLabel, nutSizeLabel, nutHasFlats, sanitized, generate, generateParts, warnings,
    suggestedFileName, Plate, threeMF, presetJSON, loadPreset, SplitBolt, boltSkeleton, crc32, zipStore,
  };
})();
if (typeof module !== 'undefined') module.exports = BF;
