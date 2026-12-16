import Foundation

/// Indexed triangle mesh. Counter-clockwise winding = outward normal (STL convention).
public struct Mesh: Sendable {
    public private(set) var vertices: [Vec3] = []
    public private(set) var indices: [UInt32] = []

    public init() {}

    public var triangleCount: Int { indices.count / 3 }

    @discardableResult
    public mutating func addVertex(_ v: Vec3) -> UInt32 {
        vertices.append(v)
        return UInt32(vertices.count - 1)
    }

    /// Adds a triangle; silently drops degenerate (zero-area) ones.
    public mutating func addTriangle(_ a: UInt32, _ b: UInt32, _ c: UInt32) {
        if a == b || b == c || a == c { return }
        let va = vertices[Int(a)], vb = vertices[Int(b)], vc = vertices[Int(c)]
        if (vb - va).cross(vc - va).length < 1e-14 { return }
        indices.append(a); indices.append(b); indices.append(c)
    }

    public func triangle(_ t: Int) -> (Vec3, Vec3, Vec3) {
        (vertices[Int(indices[3 * t])], vertices[Int(indices[3 * t + 1])], vertices[Int(indices[3 * t + 2])])
    }

    /// Same triangles with every vertex moved by `f`. Only use proper rotations/translations so winding stays outward.
    public func mapped(_ f: (Vec3) -> Vec3) -> Mesh {
        var m = self
        m.vertices = vertices.map(f)
        return m
    }

    /// Turned 90 degrees counter-clockwise about the Z axis (a proper rotation, so winding stays outward).
    public func rotatedZ90() -> Mesh { mapped { Vec3(-$0.y, $0.x, $0.z) } }

    /// Appends another mesh, optionally translated (used later for plate layout).
    public mutating func append(_ other: Mesh, translatedBy d: Vec3 = .zero) {
        let base = UInt32(vertices.count)
        vertices.append(contentsOf: other.vertices.map { $0 + d })
        indices.append(contentsOf: other.indices.map { $0 + base })
    }

    public var bounds: (min: Vec3, max: Vec3)? {
        guard var lo = vertices.first else { return nil }
        var hi = lo
        for v in vertices {
            lo = Vec3(Swift.min(lo.x, v.x), Swift.min(lo.y, v.y), Swift.min(lo.z, v.z))
            hi = Vec3(Swift.max(hi.x, v.x), Swift.max(hi.y, v.y), Swift.max(hi.z, v.z))
        }
        return (lo, hi)
    }

    /// Signed volume in mm^3 (positive when normals point outward).
    public var signedVolume: Double {
        var v = 0.0
        for t in 0..<triangleCount {
            let (a, b, c) = triangle(t)
            v += a.dot(b.cross(c)) / 6
        }
        return v
    }

    /// Number of edges that are not matched by an opposite-direction edge.
    /// 0 means the mesh is closed and consistently oriented. Vertices are compared by position,
    /// so coincident vertices from different rings are treated as the same point.
    public func edgeImbalance() -> Int {
        struct Q: Hashable, Comparable {
            var x: Int64, y: Int64, z: Int64
            static func < (a: Q, b: Q) -> Bool { (a.x, a.y, a.z) < (b.x, b.y, b.z) }
        }
        struct Edge: Hashable { var a: Q; var b: Q }
        func q(_ v: Vec3) -> Q {
            Q(x: Int64((v.x * 1e5).rounded()), y: Int64((v.y * 1e5).rounded()), z: Int64((v.z * 1e5).rounded()))
        }
        var net: [Edge: Int] = [:]
        for t in 0..<triangleCount {
            let (a, b, c) = triangle(t)
            let p = [q(a), q(b), q(c)]
            for e in 0..<3 {
                let s = p[e], d = p[(e + 1) % 3]
                if s == d { continue }
                if s < d { net[Edge(a: s, b: d), default: 0] += 1 }
                else { net[Edge(a: d, b: s), default: 0] -= 1 }
            }
        }
        return net.values.filter { $0 != 0 }.count
    }

    /// Binary STL, millimetres.
    public func binarySTL() -> Data {
        let n = triangleCount
        var bytes = [UInt8](repeating: 0, count: 84 + 50 * n)
        for (i, b) in Array("BoltForge binary STL (mm)".utf8).enumerated() { bytes[i] = b }
        bytes.withUnsafeMutableBytes { raw in
            raw.storeBytes(of: UInt32(n).littleEndian, toByteOffset: 80, as: UInt32.self)
            var off = 84
            func put(_ v: Vec3) {
                raw.storeBytes(of: Float(v.x).bitPattern.littleEndian, toByteOffset: off, as: UInt32.self)
                raw.storeBytes(of: Float(v.y).bitPattern.littleEndian, toByteOffset: off + 4, as: UInt32.self)
                raw.storeBytes(of: Float(v.z).bitPattern.littleEndian, toByteOffset: off + 8, as: UInt32.self)
                off += 12
            }
            for t in 0..<n {
                let (a, b, c) = triangle(t)
                put((b - a).cross(c - a).normalized)
                put(a); put(b); put(c)
                off += 2 // attribute byte count
            }
        }
        return Data(bytes)
    }
}
