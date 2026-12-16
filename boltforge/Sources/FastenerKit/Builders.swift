import Foundation

enum BoltBuilder {
    struct Layout {
        var head: HeadStyle
        var headHeight: Double
        var drive: DriveStyle   // .none = no recess
        var driveSize: Double
        var depth: Double       // recess depth
        var holeR: Double       // center hole radius, 0 = solid
        var n: Int              // angular steps per ring
        var topR: Double        // radius of the flat top face
        var yExtent: Double     // how far the recess reaches along Y (0 = none)
    }

    /// The drive that will really be cut (needs a head that supports it, a usable size and depth).
    static func activeDrive(_ c: PartConfig) -> DriveStyle {
        guard c.head.supportsDrive, c.drive != .none,
              c.driveSize >= Drives.minSize(c.drive), c.driveDepth >= 0.5 else { return .none }
        return c.drive
    }

    /// 48 steps for the classic heads, 96 where fine detail (knurls, wings, Torx, Phillips) needs it.
    static func segments(_ c: PartConfig) -> Int {
        let d = activeDrive(c)
        switch c.head {
        case .hex, .threadedRod: return Loft.segments
        case .socketCap, .setScrew: return (d == .hexKey || d == .none) ? Loft.segments : 96
        default: return 96
        }
    }

    static func layout(_ c: PartConfig, _ t: ThreadSpec) -> Layout {
        let head = c.head
        let H = (head == .threadedRod || head == .setScrew) ? 0 : c.headHeight
        let tipR = Swift.max(0.2, t.rMinor - 0.1 * t.pitch)
        let topR = HeadGeo.topRadius(c, tipR: tipR)
        let n = segments(c)
        var drive = activeDrive(c)
        var depth = 0.0
        var size = 0.0
        if drive != .none {
            size = c.driveSize
            let ext = Drives.extent(drive, size: size, topR: topR)
            depth = Swift.min(c.driveDepth, HeadGeo.maxDepth(c, ext: ext, rMajor: t.rMajor))
            if depth < 0.5 { drive = .none; depth = 0; size = 0 }
        }
        var holeR = c.holeDiameter / 2
        holeR = Swift.min(holeR, t.rMinor - 0.1 * t.pitch - 0.3)
        var yExt = 0.0
        if drive != .none {
            holeR = Swift.min(holeR, Drives.inradius(drive, size: size) - 0.4)
            yExt = Drives.yExtent(drive, size: size, n: n, topR: topR)
        }
        if holeR < 0.2 { holeR = 0 }
        return Layout(head: head, headHeight: H, drive: drive, driveSize: size, depth: depth,
                      holeR: holeR, n: n, topR: topR, yExtent: yExt)
    }

    /// Flat mode: distance from the bolt axis to the bed plane (nil when upright).
    /// The plane never cuts into the drive recess or the center hole (0.6 mm of wall is kept).
    static func flatDistance(_ c: PartConfig) -> Double? {
        guard c.printMode == .flat else { return nil }
        let t = ThreadSpec(diameter: c.diameter, pitch: c.pitch, rightHand: !c.leftHand, profile: c.profile)
        let l = layout(c, t)
        var h = t.rMajor - c.flatCut
        if l.yExtent > 0 { h = Swift.max(h, l.yExtent + 0.6) }
        if l.holeR > 0 { h = Swift.max(h, l.holeR + 0.6) }
        return h
    }

    /// Outline of a rounded (button / pan) head: starts at the flat top, swells to full radius at height zr.
    private static func dome(R: Double, H: Double, rTop: Double, zr: Double, n: Int) -> [Ring] {
        var rings: [Ring] = []
        let K = 10
        for k in 0...K {
            let u = Double(k) / Double(K)
            rings.append(Ring(z: zr * u, radii: Loft.circle(rTop + (R - rTop) * sin(Double.pi / 2 * u), n: n)))
        }
        if H > zr + 1e-9 { rings.append(Ring(z: H, radii: Loft.circle(R, n: n))) }
        return rings
    }

    /// Outer rings of the head, from the top face (z = 0) down to the underside (z = H).
    private static func headRings(_ c: PartConfig, _ l: Layout, _ t: ThreadSpec) -> [Ring] {
        let n = l.n
        let H = l.headHeight
        let R = c.headDiameter / 2
        func circ(_ r: Double) -> [Double] { Loft.circle(r, n: n) }
        switch l.head {
        case .socketCap:
            let bc = HeadGeo.capChamfer(c.headDiameter)
            return [Ring(z: 0, radii: circ(R - bc)), Ring(z: bc, radii: circ(R)), Ring(z: H, radii: circ(R))]
        case .button:
            return dome(R: R, H: H, rTop: 0.6 * R, zr: H, n: n)
        case .pan:
            return dome(R: R, H: H, rTop: 0.82 * R, zr: 0.55 * H, n: n)
        case .countersunk:
            let rim = HeadGeo.rim(H)
            let cb = Swift.min(0.3, rim)
            var r = [Ring(z: 0, radii: circ(R - cb)), Ring(z: cb, radii: circ(R))]
            if rim > cb + 1e-9 { r.append(Ring(z: rim, radii: circ(R))) }
            r.append(Ring(z: H, radii: circ(t.rMajor)))
            return r
        case .knurledThumb:
            let kd = c.knurlDepth
            let cnt = Double(c.knurlCount)
            let knurl: [Double] = (0..<n).map { i in
                let f = cnt * Double(i) / Double(n)
                let fr = f - f.rounded(.down)
                return R - kd * abs(2 * fr - 1)
            }
            return [Ring(z: 0, radii: circ(R - kd)), Ring(z: kd, radii: knurl), Ring(z: H, radii: knurl)]
        case .wing:
            let hubR = HeadGeo.hubRadius(c, rMajor: t.rMajor)
            let tw = c.wingThickness
            var rings: [Ring] = []
            let K = 10
            for k in 0...K {
                let u = Double(k) / Double(K)
                let lw = hubR + (R - hubR) * (1 - pow(u, 1.6))
                let rect = Loft.rectRadii(hx: lw, hy: tw / 2, n: n)
                rings.append(Ring(z: H * u, radii: rect.map { Swift.max($0, hubR) }))
            }
            return rings
        case .threadedRod, .setScrew:
            return []
        case .hex:
            let af = c.headDiameter
            let rf = af / 2
            let rc = rf / cos(Double.pi / 6)
            let cb = Swift.min(Swift.max(0.2, (rc - rf) * tan(Double.pi / 6)), H / 3)
            let hex = Loft.hexRadii(acrossFlats: af, n: n)
            return Loft.ramp(outer: hex, rf: rf, rc: rc, z0: 0, cb: cb, up: true) + [Ring(z: H, radii: hex)]
        }
    }

    /// Everything the bolt loft needs, before any print-pose handling.
    struct Skeleton {
        var rings: [Ring]
        var thread: ThreadSpec
        var layout: Layout
        var headHeight: Double
        var total: Double
        var threadStart: Double
        var tipR: Double
        var hasHead: Bool
    }

    static func skeleton(_ c: PartConfig) -> Skeleton {
        let t = ThreadSpec(diameter: c.diameter, pitch: c.pitch, rightHand: !c.leftHand, profile: c.profile)
        let rMaj = t.rMajor
        let l = layout(c, t)
        let n = l.n
        let hasHead = l.head != .threadedRod && l.head != .setScrew
        let H = l.headHeight
        let holeR = l.holeR
        let total = H + c.length
        let fullThread = c.threadLength >= c.length - 1e-9
        let zT0 = fullThread ? H : total - c.threadLength
        let tipR = Swift.max(0.2, t.rMinor - 0.1 * t.pitch)

        var body: [Ring] = []
        var firstZ = 0.0

        // Drive recess, from its floor up to the face on the bed.
        if l.drive != .none {
            firstZ = l.depth
            let steps: [Double] = (l.drive == .phillips) ? [1, 0.5, 0] : [1, 0]
            for f in steps {
                body.append(Ring(z: l.depth * f,
                                 radii: Drives.radii(l.drive, size: l.driveSize, f: f, n: n, topR: l.topR)))
            }
        }

        body += headRings(c, l, t)

        // Plain shank, then the shoulder where the thread starts.
        if hasHead && zT0 > H + 1e-9 {
            body.append(Ring(z: H, radii: Loft.circle(rMaj, n: n)))
            body.append(Ring(z: zT0, radii: Loft.circle(rMaj, n: n)))
        }

        for z in Threads.gridZ(z0: zT0, z1: total, pitch: t.pitch, n: n) {
            var r = Threads.radii(t, z: z, z0: zT0, n: n)
            let capEnd = tipR + (total - z)
            let capStart = hasHead ? Double.infinity : tipR + (z - zT0)
            let cap = Swift.min(capEnd, capStart)
            for i in r.indices { r[i] = Swift.min(r[i], cap) }
            body.append(Ring(z: z, radii: r))
        }

        let first = holeR > 0 ? Ring(z: firstZ, radii: Loft.circle(holeR, n: n)) : Ring.point(z: firstZ, n: n)
        let last = holeR > 0 ? Ring(z: total, radii: Loft.circle(holeR, n: n)) : Ring.point(z: total, n: n)
        return Skeleton(rings: [first] + body + [last], thread: t, layout: l, headHeight: H, total: total,
                        threadStart: zT0, tipR: tipR, hasHead: hasHead)
    }

    static func build(_ c: PartConfig) -> Mesh {
        let sk = skeleton(c)
        let holeR = sk.layout.holeR
        var rings = sk.rings

        let flatH = flatDistance(c)
        if let h = flatH {
            rings = rings.map { Ring(z: $0.z, radii: Loft.capToHalfPlane($0.radii, distance: h)) }
        }
        var mesh = Loft.build(rings: rings, closed: holeR > 0, rightHand: !c.leftHand)
        if let h = flatH {
            // Lay the bolt down: axis along X, the flat (y = -h) becomes the bed (z = 0).
            // (x, y, z) -> (z, x, y + h) is a cyclic permutation, so winding stays outward.
            mesh = mesh.mapped { Vec3($0.z, $0.x, $0.y + h) }
        }
        return mesh
    }
}

enum WasherBuilder {
    static func build(_ c: PartConfig) -> Mesh {
        let ri = c.washerInner / 2
        let ro = c.washerOuter / 2
        let T = c.washerThickness
        let ch = c.washerChamfer
        // (radius, height, isOuterEdge): the outer edge is a circle or, for square washers, a square of half-side r.
        let pts: [(Double, Double, Bool)] = [
            (ri + ch, 0, false), (ro - ch, 0, true), (ro, ch, true), (ro, T - ch, true),
            (ro - ch, T, true), (ri + ch, T, false), (ri, T - ch, false), (ri, ch, false),
        ]
        var clean: [(Double, Double, Bool)] = []
        for p in pts {
            if let l = clean.last, abs(l.0 - p.0) < 1e-9, abs(l.1 - p.1) < 1e-9 { continue }
            clean.append(p)
        }
        if clean.count > 1, let f = clean.first, let l = clean.last,
           abs(l.0 - f.0) < 1e-9, abs(l.1 - f.1) < 1e-9 {
            clean.removeLast()
        }
        let square = c.washerShape == .square
        let rings = clean.map { p -> Ring in
            if square && p.2 { return Ring(z: p.1, radii: Loft.rectRadii(hx: p.0, hy: p.0)) }
            return Ring(z: p.1, radii: Loft.circle(p.0))
        }
        return Loft.build(rings: rings, closed: true, rightHand: true)
    }
}
