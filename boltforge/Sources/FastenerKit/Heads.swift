import Foundation

/// Sizes and limits that depend on the head style.
enum HeadGeo {
    /// Short vertical band under the top edge of a countersunk head.
    static func rim(_ H: Double) -> Double { Swift.min(0.4, 0.15 * H) }
    static func capChamfer(_ headDiameter: Double) -> Double { Swift.min(0.8, 0.05 * headDiameter) }
    /// Wing screw: the round hub the wings grow out of.
    static func hubRadius(_ c: PartConfig, rMajor: Double) -> Double { Swift.max(rMajor + 1.2, 0.175 * c.headDiameter) }

    /// Radius of the flat top (the face on the print bed) that the drive is cut into.
    static func topRadius(_ c: PartConfig, tipR: Double) -> Double {
        let R = c.headDiameter / 2
        switch c.head {
        case .socketCap: return R - capChamfer(c.headDiameter)
        case .button: return 0.6 * R
        case .pan: return 0.82 * R
        case .countersunk: return R - Swift.min(0.3, rim(c.headHeight))
        case .setScrew: return tipR
        default: return 0
        }
    }

    /// Wall kept between the drive and the edge of the top face.
    static func driveMargin(_ h: HeadStyle) -> Double { h == .setScrew ? 0.25 : 0.8 }

    /// Deepest drive that still leaves material around it.
    static func maxDepth(_ c: PartConfig, ext: Double, rMajor: Double) -> Double {
        let H = c.headHeight
        switch c.head {
        case .setScrew:
            return Swift.max(0, c.length - 1.0)
        case .countersunk:
            let R = c.headDiameter / 2
            let rim = HeadGeo.rim(H)
            let run = R - rMajor
            var d = H - 0.8
            if run > 1e-9 {
                d = Swift.min(d, rim + (R - ext - 0.4) * (H - rim) / run)
            }
            return Swift.max(0, d)
        default:
            return Swift.max(0, H - 0.8)
        }
    }
}

/// Drive recesses (hex key, Torx, Phillips, slot, square). Every drive is star-shaped around the axis,
/// so it is just another ring: radius as a function of angle.
/// Slots are blind: they stop 0.6 mm short of the edge, because a slot through the rim would split the
/// head into two pieces, which the ring method cannot describe.
enum Drives {
    static let torxInnerRatio = 0.72

    static func minSize(_ s: DriveStyle) -> Double { s == .slot ? 0.5 : 1.0 }

    static func maxSize(_ s: DriveStyle, topR: Double, margin: Double) -> Double {
        let r = Swift.max(0, topR - margin)
        switch s {
        case .hexKey: return 2 * cos(Double.pi / 6) * r
        case .torx, .phillips: return 2 * r
        case .square: return 2.0.squareRoot() * r
        case .slot: return Swift.max(0, 2 * (topR - 1.1))
        case .none: return 0
        }
    }

    /// Largest distance from the axis at the top opening.
    static func extent(_ s: DriveStyle, size: Double, topR: Double) -> Double {
        switch s {
        case .hexKey: return size / (2 * cos(Double.pi / 6))
        case .torx, .phillips: return size / 2
        case .square: return size / 2 * 2.0.squareRoot()
        case .slot: return Swift.max(0, topR - 0.6)
        case .none: return 0
        }
    }

    /// Smallest distance from the axis to the wall (limits the center hole).
    static func inradius(_ s: DriveStyle, size: Double) -> Double {
        switch s {
        case .hexKey, .square, .slot: return size / 2
        case .torx: return size / 2 * torxInnerRatio
        case .phillips: return 0.11 * size * 2.0.squareRoot()
        case .none: return 0
        }
    }

    /// Radii at depth fraction f (0 = top opening, 1 = bottom of the recess).
    static func radii(_ s: DriveStyle, size: Double, f: Double, n: Int, topR: Double) -> [Double] {
        switch s {
        case .hexKey:
            return Loft.hexRadii(acrossFlats: size, n: n)
        case .square:
            return Loft.rectRadii(hx: size / 2, hy: size / 2, n: n)
        case .torx:
            let ro = size / 2, ri = ro * torxInnerRatio
            let rm = (ro + ri) / 2, amp = (ro - ri) / 2
            return (0..<n).map { i in rm + amp * cos(6 * Loft.theta(i, n)) }
        case .phillips:
            let a = size / 2 * (1 - 0.55 * f)
            let b = 0.11 * size
            let x = Loft.rectRadii(hx: a, hy: b, n: n)
            let y = Loft.rectRadii(hx: b, hy: a, n: n)
            return (0..<n).map { Swift.max(x[$0], y[$0]) }
        case .slot:
            let hy = size / 2
            let len = Swift.max(topR - 0.6, hy + 0.1)
            let hx = (len * len - hy * hy).squareRoot()
            return Loft.rectRadii(hx: hx, hy: hy, n: n)
        case .none:
            return Loft.circle(0, n: n)
        }
    }

    /// How far the recess reaches along Y (flat mode keeps a wall beyond this).
    static func yExtent(_ s: DriveStyle, size: Double, n: Int, topR: Double) -> Double {
        let r = radii(s, size: size, f: 0, n: n, topR: topR)
        var m = 0.0
        for i in 0..<n { m = Swift.max(m, r[i] * abs(sin(Loft.theta(i, n)))) }
        return m
    }
}
