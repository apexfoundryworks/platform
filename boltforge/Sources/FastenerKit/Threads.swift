import Foundation

public enum ThreadProfile: String, CaseIterable, Identifiable, Sendable, Codable {
    case iso = "ISO 60°"
    case rounded = "Rounded"
    public var id: String { rawValue }
}

public struct ThreadSpec: Sendable {
    public var diameter: Double      // major diameter, mm
    public var pitch: Double         // mm
    public var rightHand = true
    public var profile: ThreadProfile = .iso

    public init(diameter: Double, pitch: Double, rightHand: Bool = true, profile: ThreadProfile = .iso) {
        self.diameter = diameter; self.pitch = pitch; self.rightHand = rightHand; self.profile = profile
    }

    /// ISO basic thread depth: 5/8 of the fundamental triangle H = 0.866 P.
    public var depth: Double { 0.5413 * pitch }
    public var rMajor: Double { diameter / 2 }
    public var rMinor: Double { diameter / 2 - depth }

    /// External thread radius at phase u in [0,1) (u = 0.5 is the crest centre).
    /// ISO: root flat P/4, flank 5P/16, crest flat P/8, flank 5P/16.
    public func radius(phase u: Double) -> Double {
        switch profile {
        case .iso:
            let k = u * 16
            let t: Double
            if k < 2 { t = 0 }
            else if k < 7 { t = (k - 2) / 5 }
            else if k < 9 { t = 1 }
            else if k < 14 { t = (14 - k) / 5 }
            else { t = 0 }
            return rMinor + depth * t
        case .rounded:
            return rMinor + depth * (0.5 + 0.5 * cos(2 * Double.pi * (u - 0.5)))
        }
    }
}

enum Threads {
    /// Radii of the thread surface at height z. `offset` is added radially (nut clearance).
    static func radii(_ t: ThreadSpec, z: Double, z0: Double, offset: Double = 0, n: Int = Loft.segments) -> [Double] {
        let s: Double = t.rightHand ? 1 : -1
        let base = (z - z0) / t.pitch
        return (0..<n).map { i in
            var u = base - s * Double(i) / Double(n)
            u -= u.rounded(.down)
            return t.radius(phase: u) + offset
        }
    }

    /// Heights for rings: a grid at pitch/segments spacing starting at z0, plus one final ring at z1.
    static func gridZ(z0: Double, z1: Double, pitch: Double, n: Int = Loft.segments) -> [Double] {
        let dz = pitch / Double(n)
        var zs: [Double] = []
        var j = 0
        while true {
            let z = z0 + Double(j) * dz
            if z >= z1 - 1e-9 { break }
            zs.append(z)
            j += 1
        }
        zs.append(z1)
        return zs
    }
}
