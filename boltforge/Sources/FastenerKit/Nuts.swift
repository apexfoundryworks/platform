import Foundation

enum NutGeo {
    /// Wing nut: the round hub around the thread that the wings grow out of.
    static func hubRadius(_ c: PartConfig, rBore: Double) -> Double { Swift.max(rBore + 2.0, 0.16 * c.nutAF) }

    /// Cap (acorn) nut: height of the hex section and depth of the threaded blind bore.
    /// The bore stays 0.8 mm inside the dome surface and ends at most half way up the dome.
    static func capLevels(_ c: PartConfig, rBore: Double) -> (hexH: Double, boreDepth: Double) {
        let H = c.nutHeight
        let hexH = 0.55 * H
        let domeH = H - hexH
        let rf = c.nutAF / 2
        let ratio = Swift.min(0.999, (rBore + 0.8) / rf)
        let sMax = (1 - ratio * ratio).squareRoot()
        return (hexH, hexH + Swift.min(0.5, sMax) * domeH)
    }

    /// Star knob outline: rounded lobes with sharp notches between them.
    static func starRadii(_ c: PartConfig, n: Int) -> [Double] {
        let ro = c.nutAF / 2
        let rv = ro - c.nutStarDepth
        let k = Double(c.nutStarPoints)
        return (0..<n).map { i in
            let w = 0.5 + 0.5 * cos(k * Loft.theta(i, n))
            return rv + (ro - rv) * w.squareRoot()
        }
    }
}

enum NutBuilder {
    static func segments(_ c: PartConfig) -> Int {
        switch c.nut {
        case .wing, .knurledThumb, .starKnob: return 96
        default: return Loft.segments
        }
    }

    /// Outer surface rings (bottom face outward, up the outside, top face inward) and the smallest outer radius
    /// (the bore lead-in must stay inside it).
    private static func outerRings(_ c: PartConfig, _ t: ThreadSpec, n: Int, rBore: Double) -> (rings: [Ring], rMin: Double) {
        let H = c.nutHeight
        let af = c.nutAF
        let rf = af / 2
        func circ(_ r: Double) -> [Double] { Loft.circle(r, n: n) }

        // Hex-like prism (hex, thin, square, and the body of flange / cap nuts).
        func prism(outer: [Double], rc: Double, z0: Double, z1: Double, topRound: Bool, bottomFlat: Bool) -> [Ring] {
            let cb = c.nutChamfer ? Swift.min(Swift.max(0.2, (rc - rf) * tan(Double.pi / 6)), (z1 - z0) / 3) : 0
            var r: [Ring] = []
            if c.nutChamfer {
                if bottomFlat {
                    r.append(Ring(z: z0, radii: outer))
                } else {
                    r += Loft.ramp(outer: outer, rf: rf, rc: rc, z0: z0, cb: cb, up: true)
                }
                if topRound {
                    r += Loft.ramp(outer: outer, rf: rf, rc: rc, z0: z1, cb: cb, up: false)
                } else {
                    r.append(Ring(z: z1 - cb, radii: outer))
                    r.append(Ring(z: z1, radii: outer))
                }
            } else {
                r.append(Ring(z: z0, radii: outer))
                r.append(Ring(z: z1, radii: outer))
            }
            return r
        }

        switch c.nut {
        case .hex, .thin:
            let rc = rf / cos(Double.pi / 6)
            return (prism(outer: Loft.hexRadii(acrossFlats: af, n: n), rc: rc, z0: 0, z1: H, topRound: true, bottomFlat: c.flatBottom), rf)

        case .square:
            let rc = rf * 2.0.squareRoot()
            return (prism(outer: Loft.rectRadii(hx: rf, hy: rf, n: n), rc: rc, z0: 0, z1: H, topRound: true, bottomFlat: c.flatBottom), rf)

        case .flange:
            let Rf = c.nutFlangeD / 2
            let T = c.nutFlangeT
            let fc = Swift.min(0.4, T / 2)
            let hex = Loft.hexRadii(acrossFlats: af, n: n)
            var r: [Ring] = []
            if c.flatBottom {
                r.append(Ring(z: 0, radii: circ(Rf)))
            } else {
                r.append(Ring(z: 0, radii: circ(Rf - fc)))
                r.append(Ring(z: fc, radii: circ(Rf)))
            }
            r.append(Ring(z: T, radii: circ(Rf)))
            // The hex above the flange: its own chamfer rules, starting at the flange top.
            let body = prism(outer: hex, rc: rf / cos(Double.pi / 6), z0: T, z1: H, topRound: true, bottomFlat: true)
            r.append(contentsOf: body)
            return (r, rf)

        case .cap:
            let (hexH, _) = NutGeo.capLevels(c, rBore: rBore)
            let hex = Loft.hexRadii(acrossFlats: af, n: n)
            var r = prism(outer: hex, rc: rf / cos(Double.pi / 6), z0: 0, z1: hexH, topRound: true, bottomFlat: c.flatBottom)
            if !c.nutChamfer { r.append(Ring(z: hexH, radii: circ(rf))) }
            let domeH = H - hexH
            let K = 8
            for k in 1..<K {
                let u = Double(k) / Double(K)
                r.append(Ring(z: hexH + domeH * sin(Double.pi / 2 * u), radii: circ(rf * cos(Double.pi / 2 * u))))
            }
            r.append(Ring.point(z: H, n: n))   // dome apex
            return (r, rf)

        case .wing:
            let hubR = NutGeo.hubRadius(c, rBore: rBore)
            let tw = c.nutWingThickness
            var r: [Ring] = []
            let K = 10
            for k in 0...K {
                let u = Double(k) / Double(K)
                let lw = hubR + (rf - hubR) * (1 - pow(u, 1.6))
                let rect = Loft.rectRadii(hx: lw, hy: tw / 2, n: n)
                r.append(Ring(z: H * u, radii: rect.map { Swift.max($0, hubR) }))
            }
            return (r, hubR)

        case .knurledThumb:
            let kd = c.nutKnurlDepth
            let cnt = Double(c.nutKnurlCount)
            let knurl: [Double] = (0..<n).map { i in
                let f = cnt * Double(i) / Double(n)
                let fr = f - f.rounded(.down)
                return rf - kd * abs(2 * fr - 1)
            }
            let r = [Ring(z: 0, radii: circ(rf - kd)), Ring(z: kd, radii: knurl),
                     Ring(z: H - kd, radii: knurl), Ring(z: H, radii: circ(rf - kd))]
            return (r, rf - kd)

        case .starKnob:
            let star = NutGeo.starRadii(c, n: n)
            let ch = Swift.min(1.0, 0.15 * H)
            let small = star.map { $0 - ch }
            let r = [Ring(z: 0, radii: small), Ring(z: ch, radii: star),
                     Ring(z: H - ch, radii: star), Ring(z: H, radii: small)]
            return (r, c.nutAF / 2 - c.nutStarDepth - ch)
        }
    }

    static func build(_ c: PartConfig) -> Mesh {
        let t = ThreadSpec(diameter: c.diameter, pitch: c.pitch, rightHand: !c.leftHand, profile: c.profile)
        let clr = c.clearance
        let n = segments(c)
        let H = c.nutHeight
        let rBore = t.rMajor + clr
        let isCap = c.nut == .cap

        let outer = outerRings(c, t, n: n, rBore: rBore)
        var rings = outer.rings
        let rMin = outer.rMin
        var boreTop = H
        if isCap {
            boreTop = NutGeo.capLevels(c, rBore: rBore).boreDepth
            // The bore ceiling (a point on the axis, directly under the dome apex) closes the blind end.
            rings.append(Ring.point(z: boreTop, n: n))
        }

        // Thread bore: the bolt profile enlarged by the clearance, with a 45 degree lead-in at the open face(s).
        let c0 = Swift.min(0.9 * t.pitch, boreTop / 3)
        let csR = Swift.min(rBore + c0, rMin - 0.3)
        for z in Threads.gridZ(z0: 0, z1: boreTop, pitch: t.pitch, n: n).reversed() {
            var r = Threads.radii(t, z: z, z0: 0, offset: clr, n: n)
            let cs = isCap ? (csR - z) : Swift.max(csR - z, csR - (boreTop - z))
            for i in r.indices { r[i] = Swift.max(r[i], cs) }
            rings.append(Ring(z: z, radii: r))
        }
        return Loft.build(rings: rings, closed: true, rightHand: !c.leftHand)
    }
}
