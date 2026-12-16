import Foundation

/// One row of the size tables (all values in mm).
public struct SizeEntry: Identifiable, Hashable, Sendable {
    public var id: String { name }
    public let name: String
    public let d: Double        // major diameter
    public let coarse: Double   // coarse pitch
    public let fine: Double     // fine pitch
    public let hexAF: Double    // hex head / hex nut across flats
    public let hexK: Double     // hex head height
    public let nutM: Double     // hex nut thickness
    public let thinM: Double    // thin (jam) nut thickness
    public let capDk: Double    // socket cap head diameter
    public let capK: Double     // socket cap head height
    public let capS: Double     // hex key size
}

public enum Standards {
    // ISO 4017 / 4032 / 4035 / 4762 values.
    public static let metric: [SizeEntry] = [
        SizeEntry(name: "M2",   d: 2,   coarse: 0.4,  fine: 0.25, hexAF: 4,  hexK: 1.4,  nutM: 1.6,  thinM: 1.2, capDk: 3.8,  capK: 2,  capS: 1.5),
        SizeEntry(name: "M2.5", d: 2.5, coarse: 0.45, fine: 0.35, hexAF: 5,  hexK: 1.7,  nutM: 2.0,  thinM: 1.6, capDk: 4.5,  capK: 2.5, capS: 2),
        SizeEntry(name: "M3",   d: 3,   coarse: 0.5,  fine: 0.35, hexAF: 5.5, hexK: 2.0, nutM: 2.4,  thinM: 1.8, capDk: 5.5,  capK: 3,  capS: 2.5),
        SizeEntry(name: "M4",   d: 4,   coarse: 0.7,  fine: 0.5,  hexAF: 7,  hexK: 2.8,  nutM: 3.2,  thinM: 2.2, capDk: 7,    capK: 4,  capS: 3),
        SizeEntry(name: "M5",   d: 5,   coarse: 0.8,  fine: 0.5,  hexAF: 8,  hexK: 3.5,  nutM: 4.7,  thinM: 2.7, capDk: 8.5,  capK: 5,  capS: 4),
        SizeEntry(name: "M6",   d: 6,   coarse: 1.0,  fine: 0.75, hexAF: 10, hexK: 4.0,  nutM: 5.2,  thinM: 3.2, capDk: 10,   capK: 6,  capS: 5),
        SizeEntry(name: "M8",   d: 8,   coarse: 1.25, fine: 1.0,  hexAF: 13, hexK: 5.3,  nutM: 6.8,  thinM: 4,   capDk: 13,   capK: 8,  capS: 6),
        SizeEntry(name: "M10",  d: 10,  coarse: 1.5,  fine: 1.25, hexAF: 16, hexK: 6.4,  nutM: 8.4,  thinM: 5,   capDk: 16,   capK: 10, capS: 8),
        SizeEntry(name: "M12",  d: 12,  coarse: 1.75, fine: 1.5,  hexAF: 18, hexK: 7.5,  nutM: 10.8, thinM: 6,   capDk: 18,   capK: 12, capS: 10),
        SizeEntry(name: "M14",  d: 14,  coarse: 2.0,  fine: 1.5,  hexAF: 21, hexK: 8.8,  nutM: 12.8, thinM: 7,   capDk: 21,   capK: 14, capS: 12),
        SizeEntry(name: "M16",  d: 16,  coarse: 2.0,  fine: 1.5,  hexAF: 24, hexK: 10,   nutM: 14.8, thinM: 8,   capDk: 24,   capK: 16, capS: 14),
        SizeEntry(name: "M18",  d: 18,  coarse: 2.5,  fine: 1.5,  hexAF: 27, hexK: 11.5, nutM: 15.8, thinM: 9,   capDk: 27,   capK: 18, capS: 14),
        SizeEntry(name: "M20",  d: 20,  coarse: 2.5,  fine: 1.5,  hexAF: 30, hexK: 12.5, nutM: 18,   thinM: 10,  capDk: 30,   capK: 20, capS: 17),
        SizeEntry(name: "M22",  d: 22,  coarse: 2.5,  fine: 1.5,  hexAF: 34, hexK: 14,   nutM: 19.4, thinM: 11,  capDk: 33,   capK: 22, capS: 17),
        SizeEntry(name: "M24",  d: 24,  coarse: 3.0,  fine: 2.0,  hexAF: 36, hexK: 15,   nutM: 21.5, thinM: 12,  capDk: 36,   capK: 24, capS: 19),
    ]

    /// The metric table row closest to a diameter (used for head proportions of custom sizes).
    public static func nearest(diameter d: Double) -> SizeEntry {
        metric.min { abs($0.d - d) < abs($1.d - d) }!
    }

    private static func inch(_ x: Double) -> Double { x * 25.4 }

    // UNC / UNF with ASME B18.2 / B18.3 style head and nut sizes.
    public static let imperial: [SizeEntry] = [
        SizeEntry(name: "#6",    d: inch(0.138),  coarse: 25.4 / 32, fine: 25.4 / 40, hexAF: inch(0.25),   hexK: inch(0.109), nutM: inch(0.109), thinM: inch(0.075), capDk: inch(0.226), capK: inch(0.138),  capS: inch(0.0938)),
        SizeEntry(name: "#8",    d: inch(0.164),  coarse: 25.4 / 32, fine: 25.4 / 36, hexAF: inch(0.34375), hexK: inch(0.125), nutM: inch(0.125), thinM: inch(0.094), capDk: inch(0.270), capK: inch(0.164), capS: inch(0.125)),
        SizeEntry(name: "#10",   d: inch(0.190),  coarse: 25.4 / 24, fine: 25.4 / 32, hexAF: inch(0.375),   hexK: inch(0.150), nutM: inch(0.125), thinM: inch(0.094), capDk: inch(0.312), capK: inch(0.190), capS: inch(0.156)),
        SizeEntry(name: "1/4\"",  d: inch(0.25),   coarse: 25.4 / 20, fine: 25.4 / 28, hexAF: inch(0.4375),  hexK: inch(0.172), nutM: inch(0.219), thinM: inch(0.156), capDk: inch(0.375), capK: inch(0.25),   capS: inch(0.1875)),
        SizeEntry(name: "5/16\"", d: inch(0.3125), coarse: 25.4 / 18, fine: 25.4 / 24, hexAF: inch(0.5),     hexK: inch(0.219), nutM: inch(0.266), thinM: inch(0.1875), capDk: inch(0.469), capK: inch(0.3125), capS: inch(0.25)),
        SizeEntry(name: "3/8\"",  d: inch(0.375),  coarse: 25.4 / 16, fine: 25.4 / 24, hexAF: inch(0.5625),  hexK: inch(0.25),  nutM: inch(0.328), thinM: inch(0.219), capDk: inch(0.562), capK: inch(0.375),  capS: inch(0.3125)),
        SizeEntry(name: "7/16\"", d: inch(0.4375), coarse: 25.4 / 14, fine: 25.4 / 20, hexAF: inch(0.625),   hexK: inch(0.297), nutM: inch(0.375), thinM: inch(0.25),  capDk: inch(0.656), capK: inch(0.4375), capS: inch(0.375)),
        SizeEntry(name: "1/2\"",  d: inch(0.5),    coarse: 25.4 / 13, fine: 25.4 / 20, hexAF: inch(0.75),    hexK: inch(0.344), nutM: inch(0.4375), thinM: inch(0.3125), capDk: inch(0.75),  capK: inch(0.5),    capS: inch(0.375)),
    ]
}

/// ISO 7092 (small), 7089 (normal), 7093 (large). Rows: d, inner, outer, thickness.
public enum Washers {
    typealias Row = (d: Double, inner: Double, outer: Double, t: Double)

    static let small: [Row] = [
        (2, 2.2, 4.5, 0.3), (3, 3.2, 6, 0.5), (4, 4.3, 8, 0.5), (5, 5.3, 9, 1.0),
        (6, 6.4, 11, 1.6), (8, 8.4, 15, 1.6), (10, 10.5, 18, 1.6), (12, 13, 20, 2.0),
        (16, 17, 28, 2.5), (20, 21, 34, 3.0), (24, 25, 39, 4.0),
    ]
    static let normal: [Row] = [
        (2, 2.2, 5, 0.3), (2.5, 2.7, 6, 0.5), (3, 3.2, 7, 0.5), (4, 4.3, 9, 0.8), (5, 5.3, 10, 1.0),
        (6, 6.4, 12, 1.6), (8, 8.4, 16, 1.6), (10, 10.5, 20, 2.0), (12, 13, 24, 2.5),
        (14, 15, 28, 2.5), (16, 17, 30, 3.0), (20, 21, 37, 3.0), (24, 25, 44, 4.0),
    ]
    static let large: [Row] = [
        (3, 3.2, 9, 0.8), (4, 4.3, 12, 1.0), (5, 5.3, 15, 1.2), (6, 6.4, 18, 1.6),
        (8, 8.4, 24, 2.0), (10, 10.5, 30, 2.5), (12, 13, 37, 3.0), (16, 17, 50, 3.0),
        (20, 21, 60, 4.0), (24, 25, 72, 5.0),
    ]

    /// Interpolates the table for any bolt diameter (imperial and custom sizes included).
    public static func dimensions(size: WasherSize, d: Double) -> (inner: Double, outer: Double, thickness: Double) {
        let table: [Row]
        switch size {
        case .small: table = small
        case .large: table = large
        default: table = normal
        }
        if let first = table.first, d <= first.d {
            let k = d / first.d
            return (first.inner * k, first.outer * k, max(0.2, first.t * k))
        }
        if let last = table.last, d >= last.d {
            let k = d / last.d
            return (last.inner * k, last.outer * k, last.t * k)
        }
        for i in 0..<(table.count - 1) {
            let a = table[i], b = table[i + 1]
            if d >= a.d && d <= b.d {
                let f = (d - a.d) / (b.d - a.d)
                return (a.inner + (b.inner - a.inner) * f,
                        a.outer + (b.outer - a.outer) * f,
                        a.t + (b.t - a.t) * f)
            }
        }
        return (d * 1.05, d * 2, d * 0.15)
    }
}
