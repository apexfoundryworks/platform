import Foundation

public enum PartKind: String, CaseIterable, Identifiable, Sendable, Codable {
    case bolt = "Bolt"
    case nut = "Nut"
    case washer = "Washer"
    public var id: String { rawValue }
}

public enum HeadStyle: String, CaseIterable, Identifiable, Sendable, Codable {
    case hex = "Hex"
    case socketCap = "Socket cap"
    case button = "Button"
    case countersunk = "Countersunk"
    case pan = "Pan"
    case knurledThumb = "Knurled thumb"
    case wing = "Wing"
    case setScrew = "Set screw"
    case threadedRod = "Threaded rod"
    public var id: String { rawValue }
    public var isImplemented: Bool { true }
    /// Heads with a recess (hex key, Torx, ...) cut into the face that sits on the bed.
    public var supportsDrive: Bool {
        switch self {
        case .socketCap, .button, .countersunk, .pan, .setScrew: return true
        default: return false
        }
    }
}

public enum DriveStyle: String, CaseIterable, Identifiable, Sendable, Codable {
    case hexKey = "Hex key (Allen)"
    case torx = "Torx"
    case phillips = "Phillips"
    case slot = "Slot"
    case square = "Square (Robertson)"
    case none = "None"
    public var id: String { rawValue }
    public var sizeLabel: String {
        switch self {
        case .hexKey: return "Hex key size (across flats)"
        case .torx: return "Torx size (tip to tip)"
        case .phillips: return "Phillips size (tip to tip)"
        case .slot: return "Slot width"
        case .square: return "Square size (across flats)"
        case .none: return "Drive size"
        }
    }
}

public enum NutStyle: String, CaseIterable, Identifiable, Sendable, Codable {
    case hex = "Hex"
    case thin = "Thin (jam)"
    case square = "Square"
    case flange = "Flange"
    case cap = "Cap (acorn)"
    case wing = "Wing"
    case knurledThumb = "Knurled thumb"
    case starKnob = "Star knob"
    public var id: String { rawValue }
    public var isImplemented: Bool { true }
    /// What the nutAF field means for this style.
    public var sizeLabel: String {
        switch self {
        case .wing: return "Wing span"
        case .knurledThumb, .starKnob: return "Knob diameter"
        default: return "Across flats"
        }
    }
    /// Styles whose outline is a hexagon or square (chamfer options apply).
    public var hasFlats: Bool {
        switch self {
        case .hex, .thin, .square, .flange, .cap: return true
        default: return false
        }
    }
}

public enum PrintMode: String, CaseIterable, Identifiable, Sendable, Codable {
    /// Bolt stands on its head (or end, for rod) with the thread pointing up.
    case upright = "Upright"
    /// Bolt lies on its side on a flat cut along its whole length (head included).
    case flat = "Flat"
    public var id: String { rawValue }
}

public enum WasherShape: String, CaseIterable, Identifiable, Sendable, Codable {
    case round = "Round"
    case square = "Square"
    public var id: String { rawValue }
}

public enum WasherSize: String, CaseIterable, Identifiable, Sendable, Codable {
    case small = "Small"
    case normal = "Normal"
    case large = "Large"
    case custom = "Custom"
    public var id: String { rawValue }
}

/// Everything needed to generate one part. All lengths are millimetres.
public struct PartConfig: Hashable, Sendable, Codable {
    public var kind: PartKind = .bolt

    // Thread (bolt and nut)
    public var diameter: Double = 8
    public var pitch: Double = 1.25
    public var leftHand: Bool = false
    public var profile: ThreadProfile = .iso
    /// Radial gap between bolt and nut thread (nut bore is enlarged by this much).
    public var clearance: Double = 0.45

    // Bolt
    public var head: HeadStyle = .hex
    /// Across-flats for hex heads, diameter for round heads.
    public var headDiameter: Double = 13
    public var headHeight: Double = 5.3
    public var driveSize: Double = 6
    public var driveDepth: Double = 4
    public var drive: DriveStyle = .hexKey
    /// ISO hex key size for the current bolt size; the other drives are scaled from it.
    public var driveBase: Double = 6
    /// Knurled thumb head: number of teeth and tooth depth.
    public var knurlCount: Int = 24
    public var knurlDepth: Double = 0.6
    /// Wing head: thickness of the wings (the head diameter is the wing span).
    public var wingThickness: Double = 4
    /// Length under the head.
    public var length: Double = 30
    /// Threaded length measured from the tip. >= length means fully threaded.
    public var threadLength: Double = 30
    /// Through hole along the axis, 0 = solid.
    public var holeDiameter: Double = 0
    public var printMode: PrintMode = .upright
    /// Flat mode: how far below the major (outer) thread radius the flat is cut.
    public var flatCut: Double = 0.6
    /// Split the bolt lengthwise into two halves printed cut-face down, plus dowel pins that join them.
    public var splitBolt: Bool = false
    /// Dowel pin diameter, 0 = automatic (about a third of the bolt diameter).
    public var pinDiameter: Double = 0
    /// Radial gap between a pin and its hole.
    public var pinClearance: Double = 0.15

    // Nut
    public var nut: NutStyle = .hex
    public var nutAF: Double = 13
    public var nutHeight: Double = 6.8
    /// Wing, knurled and star styles: nutAF is the overall span / diameter.
    public var nutChamfer: Bool = true
    public var nutFlangeD: Double = 17.6
    public var nutFlangeT: Double = 2
    public var nutWingThickness: Double = 4
    public var nutKnurlCount: Int = 28
    public var nutKnurlDepth: Double = 0.6
    public var nutStarPoints: Int = 5
    public var nutStarDepth: Double = 4
    /// No chamfer on the face that sits on the print bed.
    public var flatBottom: Bool = false

    // Washer
    public var washerShape: WasherShape = .round
    public var washerSize: WasherSize = .normal
    public var washerInner: Double = 8.4
    public var washerOuter: Double = 16
    public var washerThickness: Double = 1.6
    public var washerChamfer: Double = 0.3

    public init() {}

    /// Fill thread, head, nut and washer dimensions from a standard size.
    public mutating func applyStandard(_ s: SizeEntry, fine: Bool) {
        diameter = s.d
        pitch = fine ? s.fine : s.coarse
        applyHeadDefaults(s)
        applyNutDefaults(s)
        if washerSize != .custom { applyWasher() }
    }

    /// Nut dimensions for the current nut style (hex, thin, square follow ISO / DIN tables; the knobs are proportional to the diameter).
    public mutating func applyNutDefaults(_ s: SizeEntry) {
        let d = diameter
        nutAF = s.hexAF
        nutHeight = s.nutM
        switch nut {
        case .hex: break
        case .thin: nutHeight = s.thinM
        case .square: break
        case .flange:
            nutHeight = r1(d)
            nutFlangeD = r1(2.2 * d)
            nutFlangeT = Swift.max(1, r1(0.25 * d))
        case .cap:
            nutHeight = r1(1.8 * d + 0.6)
        case .wing:
            nutAF = r1(4.5 * d)
            nutHeight = r1(2 * d)
            nutWingThickness = Swift.max(2, r1(0.5 * d))
        case .knurledThumb:
            nutAF = r1(2.7 * d)
            nutHeight = Swift.max(5, r1(1.1 * d))
            nutKnurlDepth = Swift.min(1.2, Swift.max(0.3, r1(0.03 * nutAF)))
            nutKnurlCount = Swift.min(48, Swift.max(12, Int((Double.pi * nutAF / 2.2).rounded())))
        case .starKnob:
            nutAF = r1(3.2 * d)
            nutHeight = r1(1.4 * d)
            nutStarPoints = 5
            nutStarDepth = r1(0.3 * nutAF / 2)
        }
    }

    /// Head and drive dimensions for the current head style (proportions follow common standards, e.g. ISO 7380 / 10642 / 7045).
    public mutating func applyHeadDefaults(_ s: SizeEntry) {
        let d = diameter
        driveBase = s.capS
        switch head {
        case .hex, .threadedRod:
            headDiameter = s.hexAF
            headHeight = s.hexK
        case .socketCap:
            headDiameter = s.capDk
            headHeight = s.capK
            driveDepth = Swift.max(1, r1(s.capK * 0.55))
        case .button:
            headDiameter = r1(1.75 * d)
            headHeight = r1(0.55 * d)
            driveDepth = Swift.max(1, r1(headHeight * 0.55))
        case .countersunk:
            headDiameter = r1(2 * d)
            headHeight = r1(0.5 * d + 0.4)
            driveDepth = Swift.max(1, r1(headHeight * 0.55))
        case .pan:
            headDiameter = r1(2 * d)
            headHeight = r1(0.7 * d)
            driveDepth = Swift.max(1, r1(headHeight * 0.6))
        case .knurledThumb:
            headDiameter = r1(2.5 * d)
            headHeight = Swift.max(4, r1(d))
            knurlDepth = Swift.min(1.2, Swift.max(0.3, r1(0.03 * headDiameter)))
            knurlCount = Swift.min(48, Swift.max(12, Int((Double.pi * headDiameter / 2.2).rounded())))
        case .wing:
            headDiameter = r1(4 * d)
            headHeight = r1(1.6 * d)
            wingThickness = Swift.max(2, r1(0.5 * d))
        case .setScrew:
            driveBase = Swift.max(0.8, r1(0.67 * s.capS))
            driveDepth = Swift.max(1, r1(0.5 * d))
        }
        applyDriveDefaults()
    }

    /// Size of the drive recess from the hex key size of the current bolt (a sensible start; any value can be typed).
    public mutating func applyDriveDefaults() {
        switch drive {
        case .hexKey: driveSize = driveBase
        case .torx, .phillips: driveSize = r1(driveBase * 1.15)
        case .square: driveSize = r1(driveBase * 0.8)
        case .slot: driveSize = Swift.max(0.6, r1(0.2 * diameter))
        case .none: break
        }
    }

    /// Washer dimensions for the current bolt diameter and washer size.
    public mutating func applyWasher() {
        guard washerSize != .custom else { return }
        let w = Washers.dimensions(size: washerSize, d: diameter)
        washerInner = w.inner
        washerOuter = w.outer
        washerThickness = w.thickness
    }
}

private func r1(_ x: Double) -> Double { (x * 10).rounded() / 10 }
