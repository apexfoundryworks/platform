import Foundation

public struct PlateSettings: Hashable, Sendable, Codable {
    public var width: Double = 256
    public var depth: Double = 256
    /// Free space kept between parts (and half of it at the plate edge).
    public var gap: Double = 4
    public init() {}
}

/// One entry on the plate: a part configuration and how many copies of it.
public struct PlateItem: Hashable, Sendable, Codable, Identifiable {
    public var id = UUID()
    public var config: PartConfig
    public var count: Int
    public var label: String
    public init(config: PartConfig, count: Int = 1, label: String) {
        self.config = config; self.count = count; self.label = label
    }
}

/// A part positioned on the plate, with its mesh already moved and turned into place.
public struct PlacedPart: Sendable {
    public let name: String
    public let x: Double        // lower-left corner on the plate
    public let y: Double
    public let width: Double    // footprint after any turn
    public let depth: Double
    public let rotated: Bool
    public let mesh: Mesh
}

public struct PlateBuild: Sendable {
    public var parts: [PlacedPart]
    public var fits: Bool
    /// Everything in one mesh (for a single STL).
    public var merged: Mesh {
        var m = Mesh()
        for p in parts { m.append(p.mesh) }
        return m
    }
}

public enum Plate {
    public static let maxParts = 10

    public struct Slot: Equatable {
        public var x: Double, y: Double, w: Double, h: Double
        public var rotated: Bool
    }

    /// Shelf packing: every footprint is turned so its long side runs along X, then rows are filled
    /// tallest first. Returns one slot per input (in input order) and whether all of them are on the plate.
    public static func arrange(sizes: [(w: Double, h: Double)], settings s: PlateSettings) -> (slots: [Slot], fits: Bool) {
        let margin = s.gap / 2
        var items: [(index: Int, w: Double, h: Double, rotated: Bool)] = []
        for (i, z) in sizes.enumerated() {
            if z.w >= z.h { items.append((i, z.w, z.h, false)) } else { items.append((i, z.h, z.w, true)) }
        }
        items.sort { a, b in a.h != b.h ? a.h > b.h : a.w > b.w }

        var slots = [Slot](repeating: Slot(x: 0, y: 0, w: 0, h: 0, rotated: false), count: sizes.count)
        var cx = margin, cy = margin, rowH = 0.0
        var fits = true
        for it in items {
            if cx + it.w + margin > s.width + 1e-9 && cx > margin + 1e-9 {
                cy += rowH + s.gap
                cx = margin
                rowH = 0
            }
            slots[it.index] = Slot(x: cx, y: cy, w: it.w, h: it.h, rotated: it.rotated)
            if cx + it.w + margin > s.width + 1e-9 || cy + it.h + margin > s.depth + 1e-9 { fits = false }
            cx += it.w + s.gap
            rowH = Swift.max(rowH, it.h)
        }
        return (slots, fits)
    }

    /// Lays parts out on the plate. Meshes must already be in print orientation (Z = 0 is the bed).
    public static func build(parts: [(name: String, mesh: Mesh)], settings: PlateSettings) -> PlateBuild {
        var sizes: [(w: Double, h: Double)] = []
        for p in parts {
            if let b = p.mesh.bounds { sizes.append((b.max.x - b.min.x, b.max.y - b.min.y)) }
            else { sizes.append((0, 0)) }
        }
        let (slots, fits) = arrange(sizes: sizes, settings: settings)
        var placed: [PlacedPart] = []
        for (i, p) in parts.enumerated() {
            let slot = slots[i]
            let turned = slot.rotated ? p.mesh.rotatedZ90() : p.mesh
            guard let b = turned.bounds else { continue }
            var out = Mesh()
            out.append(turned, translatedBy: Vec3(slot.x - b.min.x, slot.y - b.min.y, 0))
            placed.append(PlacedPart(name: p.name, x: slot.x, y: slot.y, width: slot.w, depth: slot.h,
                                     rotated: slot.rotated, mesh: out))
        }
        return PlateBuild(parts: placed, fits: fits)
    }
}
