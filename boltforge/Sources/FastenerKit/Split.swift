import Foundation

/// Split bolt: the bolt is cut lengthwise through its axis into two halves that print cut-face down,
/// with two blind pin holes in each cut face and two loose dowel pins that join them.
///
/// The halves reuse the normal bolt rings: half A takes the samples at angles 0...180 degrees,
/// half B the samples at 180...360 degrees turned back by 180 degrees (a proper rotation, so it
/// is not mirrored). The flat cut face (plane y = 0) is triangulated level by level, with the
/// pin holes cut out of it, so the surface stays exactly closed.
enum SplitBolt {
    struct Hole { var z: Double; var rho: Double }

    struct Plan {
        var holes: [Hole]
        var rho: Double      // hole radius (pin radius + clearance)
        var depth: Double    // hole depth measured from the cut face
        var pinDiameter: Double
        var pinLength: Double
        var reason: String?  // why there are no holes, if there are none
    }

    static let holeSteps = 16
    static let eps = 1e-9

    static func pinDiameter(_ c: PartConfig, _ t: ThreadSpec) -> Double {
        if c.pinDiameter > 0 { return c.pinDiameter }
        let base = Swift.min(Swift.max(0.33 * c.diameter, 1.6), 8)
        return Swift.min(base, 2 * (0.55 * t.rMinor - c.pinClearance))
    }

    /// Chooses the pin size and where the holes go. Empty `holes` when the bolt is too small.
    static func plan(_ c: PartConfig, _ sk: BoltBuilder.Skeleton) -> Plan {
        let t = sk.thread
        let pinD = pinDiameter(c, t)
        let rho = pinD / 2 + c.pinClearance
        func noHoles(_ why: String) -> Plan {
            Plan(holes: [], rho: rho, depth: 0, pinDiameter: pinD, pinLength: 0, reason: why)
        }
        if pinD < 1.0 || rho > 0.6 * t.rMinor { return noHoles("The bolt is too thin for pin holes") }
        let depth = (t.rMinor * t.rMinor - rho * rho).squareRoot() - 0.6
        if depth < 1.0 { return noHoles("The bolt is too thin for pin holes (about M5 or larger is needed)") }
        let chamfer = t.rMajor - sk.tipR
        let lowest = (sk.hasHead ? sk.headHeight : chamfer) + 1.0
        let highest = sk.total - chamfer - 1.0
        let lo = lowest + rho, hi = highest - rho
        if hi < lo { return noHoles("The bolt is too short for pin holes") }
        let partial = c.threadLength < c.length - 1e-9
        let cands: [Double] = (hi - lo < 2 * rho + 2.0) ? [(lo + hi) / 2] : [lo + 0.2 * (hi - lo), lo + 0.8 * (hi - lo)]
        var zs: [Double] = []
        for var zp in cands {
            if partial && sk.threadStart - rho - 0.5 < zp && zp < sk.threadStart + rho + 0.5 {
                let a = sk.threadStart - rho - 0.5, b = sk.threadStart + rho + 0.5
                if a >= lo { zp = a } else if b <= hi { zp = b } else { continue }
            }
            if let last = zs.last, zp - last < 2 * rho + 1.0 { continue }
            zs.append(zp)
        }
        if zs.isEmpty { return noHoles("The bolt is too short for pin holes") }
        return Plan(holes: zs.map { Hole(z: $0, rho: rho) }, rho: rho, depth: depth,
                    pinDiameter: pinD, pinLength: 2 * depth - 0.5, reason: nil)
    }

    // MARK: - Building

    /// Parts in print pose, each with its own corner at x = 0, y = 0 and its lowest point at z = 0.
    static func build(_ c: PartConfig) -> [(name: String, mesh: Mesh)] {
        let sk = BoltBuilder.skeleton(c)
        let n = sk.layout.n
        let pl = plan(c, sk)
        var rings = sk.rings
        for h in pl.holes {
            for k in 0...holeSteps {
                rings = insertRing(rings, z: h.z + h.rho * cos(Double.pi * Double(k) / Double(holeSteps)))
            }
        }
        let right = !c.leftHand
        let a = half(rings: rings, n: n, rightHand: right, flip: false, holes: pl.holes, depth: pl.depth)
        let b = half(rings: rings, n: n, rightHand: right, flip: true, holes: pl.holes, depth: pl.depth)

        // (x, y, z) -> (z, x, y): a cyclic permutation, so the cut face (y = 0) lands on the bed.
        func printPose(_ m: Mesh) -> Mesh {
            let turned = m.mapped { Vec3($0.z, $0.x, $0.y) }
            guard let bb = turned.bounds else { return turned }
            return turned.mapped { $0 - Vec3(bb.min.x, bb.min.y, 0) }
        }
        var parts: [(name: String, mesh: Mesh)] = [("Half A", printPose(a)), ("Half B", printPose(b))]
        for i in pl.holes.indices {
            parts.append(("Pin \(i + 1)", pin(diameter: pl.pinDiameter, length: pl.pinLength)))
        }
        return parts
    }

    /// Parts side by side on one bed: halves one behind the other, pins at the end.
    static func merged(_ parts: [(name: String, mesh: Mesh)], gap: Double = 3) -> Mesh {
        var out = Mesh()
        var y = 0.0
        var pinX = 0.0
        var pinRowY = 0.0
        var inPins = false
        for p in parts {
            guard let bb = p.mesh.bounds else { continue }
            let isPin = p.name.hasPrefix("Pin")
            if isPin {
                if !inPins { inPins = true; pinRowY = y }
                out.append(p.mesh, translatedBy: Vec3(pinX, pinRowY, 0))
                pinX += (bb.max.x - bb.min.x) + gap
            } else {
                out.append(p.mesh, translatedBy: Vec3(0, y, 0))
                y += (bb.max.y - bb.min.y) + gap
            }
        }
        return out
    }

    static func pin(diameter: Double, length: Double) -> Mesh {
        let r = diameter / 2
        let ch = Swift.min(0.3, r / 2)
        let rings = [
            Ring.point(z: 0),
            Ring(z: 0, radii: Loft.circle(r - ch)),
            Ring(z: ch, radii: Loft.circle(r)),
            Ring(z: length - ch, radii: Loft.circle(r)),
            Ring(z: length, radii: Loft.circle(r - ch)),
            Ring.point(z: length),
        ]
        let m = Loft.build(rings: rings, closed: false, rightHand: true)
        guard let bb = m.bounds else { return m }
        return m.mapped { $0 - Vec3(bb.min.x, bb.min.y, 0) }
    }

    static func insertRing(_ rings: [Ring], z: Double) -> [Ring] {
        if rings.contains(where: { abs($0.z - z) < eps }) { return rings }
        for k in 0..<(rings.count - 1) {
            let a = rings[k], b = rings[k + 1]
            if a.z < z - eps && b.z > z + eps {
                let u = (z - a.z) / (b.z - a.z)
                let r = (0..<a.radii.count).map { (1 - u) * a.radii[$0] + u * b.radii[$0] }
                var out = rings
                out.insert(Ring(z: z, radii: r), at: k + 1)
                return out
            }
        }
        return rings
    }

    private static func dedupe(_ m: Mesh, _ ids: [UInt32]) -> [UInt32] {
        var out: [UInt32] = []
        for i in ids {
            if let l = out.last, abs(m.vertices[Int(l)].x - m.vertices[Int(i)].x) < 1e-12 { continue }
            out.append(i)
        }
        return out
    }

    /// Fills the region between two x-ascending vertex chains on parallel horizontal lines.
    private static func zipper(_ m: inout Mesh, _ b0: [UInt32], _ t0: [UInt32]) {
        let b = dedupe(m, b0), t = dedupe(m, t0)
        if b.count == 1 && t.count == 1 { return }
        func X(_ i: UInt32) -> Double { m.vertices[Int(i)].x }
        if b.count == 1 {
            for j in 0..<(t.count - 1) { m.addTriangle(b[0], t[j + 1], t[j]) }
            return
        }
        if t.count == 1 {
            for i in 0..<(b.count - 1) { m.addTriangle(b[i], b[i + 1], t[0]) }
            return
        }
        let sb = X(b[b.count - 1]) - X(b[0]), st = X(t[t.count - 1]) - X(t[0])
        var i = 0, j = 0
        while i < b.count - 1 || j < t.count - 1 {
            let advanceBottom: Bool
            if i == b.count - 1 { advanceBottom = false }
            else if j == t.count - 1 { advanceBottom = true }
            else {
                let pb = (X(b[i + 1]) - X(b[0])) / sb
                let pt = (X(t[j + 1]) - X(t[0])) / st
                advanceBottom = pb <= pt
            }
            if advanceBottom { m.addTriangle(b[i], b[i + 1], t[j]); i += 1 }
            else { m.addTriangle(b[i], t[j + 1], t[j]); j += 1 }
        }
    }

    private struct HoleLevels {
        var zp: Double
        var rho: Double
        var poles: [Int: UInt32] = [:]
        var sides: [Int: (left: UInt32, right: UInt32)] = [:]
    }

    /// One half in the cutting frame: y >= 0, flat cut face on y = 0 facing -y.
    private static func half(rings: [Ring], n: Int, rightHand: Bool, flip: Bool,
                             holes: [Hole], depth: Double) -> Mesh {
        let m = n / 2
        var mesh = Mesh()
        var idx: [[UInt32]] = []
        for ring in rings {
            if ring.radii.allSatisfy({ $0 < 1e-9 }) {
                let v = mesh.addVertex(Vec3(0, 0, ring.z))
                idx.append(Array(repeating: v, count: m + 1))
            } else {
                var row: [UInt32] = []
                for i in 0...m {
                    let r = ring.radii[(i + (flip ? m : 0)) % n]
                    let th = Loft.theta(i, n)
                    let y = (i == m) ? 0.0 : r * sin(th)
                    row.append(mesh.addVertex(Vec3(r * cos(th), y, ring.z)))
                }
                idx.append(row)
            }
        }
        // Curved surface (same strips as Loft.build, without wrapping around).
        for a in 0..<(rings.count - 1) {
            let b = a + 1
            let ascending = rings[b].z >= rings[a].z
            let diagonalAB = (rightHand == ascending)
            for i in 0..<m {
                let j = i + 1
                let a0 = idx[a][i], a1 = idx[a][j], b0 = idx[b][i], b1 = idx[b][j]
                if diagonalAB {
                    mesh.addTriangle(a0, a1, b1); mesh.addTriangle(a0, b1, b0)
                } else {
                    mesh.addTriangle(a0, a1, b0); mesh.addTriangle(a1, b1, b0)
                }
            }
        }

        // Group rings that share a height into levels.
        var levels: [[Int]] = []
        for k in rings.indices {
            if let last = levels.last, abs(rings[last[0]].z - rings[k].z) < eps { levels[levels.count - 1].append(k) }
            else { levels.append([k]) }
        }
        func X(_ i: UInt32) -> Double { mesh.vertices[Int(i)].x }

        // For one level: the chain on top of the slab below, and the chain under the slab above.
        func chains(_ ks: [Int]) -> (lower: [UInt32], upper: [UInt32]) {
            let left = ks.map { idx[$0][m] }, rightSide = ks.map { idx[$0][0] }
            if ks.count == 1 {
                let both = dedupe(mesh, left + rightSide)
                return (both, both)
            }
            func side(_ seq: [UInt32]) -> (lt: [UInt32], ub: [UInt32]) {
                let narrowing = abs(X(seq[seq.count - 1])) <= abs(X(seq[0])) + 1e-12
                let order = seq.sorted { X($0) < X($1) }
                return narrowing ? (order, [seq[seq.count - 1]]) : ([seq[0]], order)
            }
            let l = side(left), r = side(rightSide)
            return (dedupe(mesh, l.lt + r.lt), dedupe(mesh, l.ub + r.ub))
        }

        let G = levels.count
        var lower = [[[UInt32]]](repeating: [], count: G)   // intervals on top of the slab below
        var upper = [[[UInt32]]](repeating: [], count: G)   // intervals under the slab above
        var hl = holes.map { HoleLevels(zp: $0.z, rho: $0.rho) }

        for g in 0..<G {
            let ks = levels[g]
            let z = rings[ks[0]].z
            let (lo, hi) = chains(ks)
            lower[g] = [lo]; upper[g] = [hi]
            for h in hl.indices {
                let zp = hl[h].zp, rh = hl[h].rho
                if z < zp - rh - eps || z > zp + rh + eps { continue }
                guard lo.count == 2 else { continue }
                if abs(z - (zp - rh)) < eps {
                    let p = mesh.addVertex(Vec3(0, 0, z)); hl[h].poles[g] = p
                    lower[g] = [[lo[0], p, lo[1]]]
                    upper[g] = [[lo[0], p], [p, lo[1]]]
                } else if abs(z - (zp + rh)) < eps {
                    let p = mesh.addVertex(Vec3(0, 0, z)); hl[h].poles[g] = p
                    lower[g] = [[lo[0], p], [p, lo[1]]]
                    upper[g] = [[lo[0], p, lo[1]]]
                } else {
                    let hx = Swift.max(0, rh * rh - (z - zp) * (z - zp)).squareRoot()
                    let left = mesh.addVertex(Vec3(-hx, 0, z)), right = mesh.addVertex(Vec3(hx, 0, z))
                    hl[h].sides[g] = (left, right)
                    lower[g] = [[lo[0], left], [right, lo[1]]]
                    upper[g] = lower[g]
                }
            }
        }

        // Cut face, slab by slab.
        for g in 1..<max(G, 1) {
            let bottoms = upper[g - 1], tops = lower[g]
            for q in 0..<Swift.min(bottoms.count, tops.count) { zipper(&mesh, bottoms[q], tops[q]) }
        }

        // Hole walls and floors.
        for h in hl {
            guard let g0 = h.poles.keys.min(), let g1 = h.poles.keys.max(), g0 != g1 else { continue }
            var cycle: [UInt32] = [h.poles[g0]!]
            let mids = h.sides.keys.sorted()
            for g in mids { cycle.append(h.sides[g]!.right) }
            cycle.append(h.poles[g1]!)
            for g in mids.reversed() { cycle.append(h.sides[g]!.left) }
            let deep = cycle.map { v -> UInt32 in
                let p = mesh.vertices[Int(v)]
                return mesh.addVertex(Vec3(p.x, depth, p.z))
            }
            let center = mesh.addVertex(Vec3(0, depth, h.zp))
            let K = cycle.count
            for q in 0..<K {
                let q2 = (q + 1) % K
                mesh.addTriangle(cycle[q], cycle[q2], deep[q2])
                mesh.addTriangle(cycle[q], deep[q2], deep[q])
                mesh.addTriangle(center, deep[q], deep[q2])
            }
        }
        return mesh
    }
}
