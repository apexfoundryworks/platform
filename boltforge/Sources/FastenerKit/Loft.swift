import Foundation

/// One cross-section: a height and one radius per angular step.
public struct Ring {
    public var z: Double
    public var radii: [Double]
    public init(z: Double, radii: [Double]) { self.z = z; self.radii = radii }

    /// A single point on the axis (collapses to one vertex).
    public static func point(z: Double, n: Int = Loft.segments) -> Ring {
        Ring(z: z, radii: Array(repeating: 0, count: n))
    }
    var isPoint: Bool { radii.allSatisfy { $0 < 1e-9 } }
}

/// Builds a closed surface from a sequence of rings that share one axis (Z).
///
/// Think of it as revolving a profile, except every angle may have its own profile radius.
/// That one trick covers circles, hexagons, chamfers AND helical threads
/// (a thread is just radius = f(z/pitch - angle/2π)).
///
/// Rules: the ring path must go counter-clockwise in the (r, z) half-plane
/// (bottom face outward, up the outside, top face inward) so normals point out.
/// Open paths start and end with `Ring.point`; closed paths (nuts, washers) wrap around.
public enum Loft {
    /// Smooth chamfer: intermediate rings follow a cone cut through the polygon so the facets stay clean.
    public static func ramp(outer: [Double], rf: Double, rc: Double, z0: Double, cb: Double, up: Bool, steps K: Int = 4) -> [Ring] {
        var rs: [Ring] = []
        for k in 0...K {
            let f = Double(k) / Double(K), rr = rf + (rc - rf) * f
            let radii = k == K ? outer : outer.map { Swift.min($0, rr) }
            rs.append(Ring(z: up ? z0 + cb * f : z0 - cb * f, radii: radii))
        }
        return up ? rs : rs.reversed()
    }

    /// Default angular steps per revolution. Any multiple of 48 keeps hex corners and the thread profile
    /// (16 phase steps per pitch) exactly aligned; heads with fine detail (knurls, wings, Torx, Phillips) use 96.
    /// Every ring of one mesh must have the same count, which `build` takes from the first ring.
    public static let segments = 48

    public static func theta(_ i: Int, _ n: Int = Loft.segments) -> Double { 2 * Double.pi * Double(i) / Double(n) }

    public static func circle(_ r: Double, n: Int = Loft.segments) -> [Double] { Array(repeating: r, count: n) }

    /// Hexagon with corners at 0°, 60°, ...
    public static func hexRadii(acrossFlats af: Double, n: Int = Loft.segments) -> [Double] {
        (0..<n).map { i in
            let a = theta(i, n).truncatingRemainder(dividingBy: Double.pi / 3) - Double.pi / 6
            return af / 2 / cos(a)
        }
    }

    /// Rectangle centred on the axis: half-size hx along X and hy along Y (also covers squares and slots).
    public static func rectRadii(hx: Double, hy: Double, n: Int = Loft.segments) -> [Double] {
        (0..<n).map { i in
            let th = theta(i, n)
            let c = abs(cos(th)), s = abs(sin(th))
            var r = Double.infinity
            if c > 1e-9 { r = Swift.min(r, hx / c) }
            if s > 1e-9 { r = Swift.min(r, hy / s) }
            return r
        }
    }

    /// Cuts a flat on the -Y side: no point may go below y = -h. Works because every ring is star-shaped around the axis.
    public static func capToHalfPlane(_ radii: [Double], distance h: Double) -> [Double] {
        var out = radii
        for i in 0..<out.count {
            let s = sin(theta(i, out.count))
            if s < -1e-9 { out[i] = min(out[i], h / -s) }
        }
        return out
    }

    public static func build(rings: [Ring], closed: Bool, rightHand: Bool) -> Mesh {
        var mesh = Mesh()
        let n = rings.first?.radii.count ?? segments
        var idx: [[UInt32]] = []
        idx.reserveCapacity(rings.count)
        for ring in rings {
            if ring.isPoint {
                let v = mesh.addVertex(Vec3(0, 0, ring.z))
                idx.append(Array(repeating: v, count: n))
            } else {
                var row: [UInt32] = []
                row.reserveCapacity(n)
                for i in 0..<n {
                    let th = theta(i, n)
                    row.append(mesh.addVertex(Vec3(ring.radii[i] * cos(th), ring.radii[i] * sin(th), ring.z)))
                }
                idx.append(row)
            }
        }
        let pairs = closed ? rings.count : rings.count - 1
        for p in 0..<max(pairs, 0) {
            let a = p, b = (p + 1) % rings.count
            let ascending = rings[b].z >= rings[a].z
            // Split each quad along the helix so thread crests stay sharp.
            let diagonalAB = (rightHand == ascending)
            for i in 0..<n {
                let j = (i + 1) % n
                let a0 = idx[a][i], a1 = idx[a][j], b0 = idx[b][i], b1 = idx[b][j]
                if diagonalAB {
                    mesh.addTriangle(a0, a1, b1)
                    mesh.addTriangle(a0, b1, b0)
                } else {
                    mesh.addTriangle(a0, a1, b0)
                    mesh.addTriangle(a1, b1, b0)
                }
            }
        }
        return mesh
    }
}
