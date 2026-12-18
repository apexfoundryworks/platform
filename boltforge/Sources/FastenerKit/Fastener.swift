import Foundation

private extension Double {
    func clamped(_ lo: Double, _ hi: Double) -> Double { Swift.min(Swift.max(self, lo), Swift.max(lo, hi)) }
}

extension PartConfig {
    /// Returns a copy with every value forced into a range that produces valid, printable geometry.
    public func sanitized() -> PartConfig {
        var c = self
        c.diameter = c.diameter.clamped(1.0, 80)
        c.pitch = c.pitch.clamped(0.2, c.diameter * 0.5)
        c.clearance = c.clearance.clamped(0, 1)
        let t = ThreadSpec(diameter: c.diameter, pitch: c.pitch)

        // Bolt
        c.length = c.length.clamped(Swift.max(c.pitch * 2, 1), 400)
        c.threadLength = c.threadLength.clamped(c.pitch, c.length)
        c.headHeight = c.headHeight.clamped(1.0, 80)
        c.knurlCount = Swift.min(Swift.max(c.knurlCount, 6), 64)
        c.knurlDepth = c.knurlDepth.clamped(0.1, Swift.min(3, 0.4 * c.headHeight))
        switch c.head {
        case .socketCap, .button, .pan, .countersunk:
            c.headDiameter = c.headDiameter.clamped(c.diameter + 2, 200)
        case .knurledThumb:
            c.headDiameter = c.headDiameter.clamped(c.diameter + 2 + 2 * c.knurlDepth, 200)
        case .wing:
            c.headDiameter = c.headDiameter.clamped(c.diameter + 6, 300)
            let hub = HeadGeo.hubRadius(c, rMajor: t.rMajor)
            c.wingThickness = c.wingThickness.clamped(1.2, 2 * hub)
        default:
            c.headDiameter = c.headDiameter.clamped(c.diameter + 1, 200)
        }
        c.flatCut = c.flatCut.clamped(0.1, 0.35 * t.rMajor)
        if c.head.supportsDrive && c.drive != .none {
            let tipR = Swift.max(0.2, t.rMinor - 0.1 * t.pitch)
            let topR = HeadGeo.topRadius(c, tipR: tipR)
            let maxS = Drives.maxSize(c.drive, topR: topR, margin: HeadGeo.driveMargin(c.head))
            c.driveSize = c.driveSize.clamped(0, maxS)
            let ext = Drives.extent(c.drive, size: c.driveSize, topR: topR)
            c.driveDepth = c.driveDepth.clamped(0, Swift.max(0, HeadGeo.maxDepth(c, ext: ext, rMajor: t.rMajor)))
        }
        let maxHole = 2 * (t.rMinor - 0.1 * t.pitch - 0.3)
        c.holeDiameter = c.holeDiameter.clamped(0, Swift.max(0, maxHole))
        let active = BoltBuilder.activeDrive(c)
        if active != .none {
            c.holeDiameter = Swift.min(c.holeDiameter, 2 * (Drives.inradius(active, size: c.driveSize) - 0.4))
        }
        if c.holeDiameter < 0.4 { c.holeDiameter = 0 }
        c.pinClearance = c.pinClearance.clamped(0.05, 0.5)
        if c.pinDiameter > 0 {
            c.pinDiameter = c.pinDiameter.clamped(1.0, Swift.max(1.0, 2 * (0.55 * t.rMinor - c.pinClearance)))
        }
        if c.splitBolt {
            // The cut runs through the axis, so there is no recess or center hole; the pins take their place.
            c.drive = .none
            c.holeDiameter = 0
            c.printMode = .upright
        }

        // Nut
        let rBore = t.rMajor + c.clearance
        c.nutHeight = c.nutHeight.clamped(0.8, 120)
        c.nutKnurlCount = Swift.min(Swift.max(c.nutKnurlCount, 6), 64)
        c.nutKnurlDepth = c.nutKnurlDepth.clamped(0.1, Swift.min(3, 0.3 * c.nutHeight))
        c.nutStarPoints = Swift.min(Swift.max(c.nutStarPoints, 3), 12)
        let minAF = c.diameter + 2 * c.clearance + 1.4
        switch c.nut {
        case .hex, .thin, .square:
            c.nutAF = c.nutAF.clamped(minAF, 250)
        case .flange:
            c.nutAF = c.nutAF.clamped(minAF, 250)
            c.nutFlangeD = c.nutFlangeD.clamped(c.nutAF * 1.1547 + 1, 400)
            c.nutFlangeT = c.nutFlangeT.clamped(0.8, Swift.max(0.8, c.nutHeight - 1.0))
        case .cap:
            c.nutHeight = Swift.max(c.nutHeight, 3)
            c.nutAF = c.nutAF.clamped(c.diameter + 2 * c.clearance + 2.0, 250)
        case .wing:
            c.nutAF = c.nutAF.clamped(c.diameter + 2 * c.clearance + 8, 400)
            c.nutWingThickness = c.nutWingThickness.clamped(1.2, 2 * NutGeo.hubRadius(c, rBore: rBore))
        case .knurledThumb:
            c.nutAF = c.nutAF.clamped(c.diameter + 2 * c.clearance + 2.4 + 2 * c.nutKnurlDepth, 300)
        case .starKnob:
            c.nutAF = c.nutAF.clamped(2 * (rBore + 1.7), 300)
            c.nutStarDepth = c.nutStarDepth.clamped(0.1, Swift.max(0.1, c.nutAF / 2 - rBore - 1.2))
        }

        // Washer
        c.washerInner = c.washerInner.clamped(0.5, 200)
        c.washerOuter = c.washerOuter.clamped(c.washerInner + 0.8, 400)
        c.washerThickness = c.washerThickness.clamped(0.2, 50)
        c.washerChamfer = c.washerChamfer.clamped(0, Swift.min(c.washerThickness / 2, (c.washerOuter - c.washerInner) / 2))
        return c
    }
}

public enum PrintMaterial: String, CaseIterable, Identifiable {
    case plaPlus = "PLA+", pla = "PLA", petg = "PETG", abs = "ABS / ASA", resin = "Resin"
    public var id: String { rawValue }
    public var clearance: Double {
        switch self { case .plaPlus: return 0.6; case .pla: return 0.25; case .petg: return 0.35; case .abs: return 0.30; case .resin: return 0.15 }
    }
    /// Solid density in g/cm³.
    public var density: Double {
        switch self { case .plaPlus, .pla: return 1.24; case .petg: return 1.27; case .abs: return 1.05; case .resin: return 1.10 }
    }
    public var pinClearance: Double {
        switch self { case .petg: return 0.20; case .resin: return 0.10; default: return 0.15 }
    }
}

public enum Fastener {
    public static let version = "4.7"
    public static let fitClearances: [Double] = [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45]

    /// A short test bolt plus five nuts at different clearances, to find the right fit for a printer.
    public static func fitTestItems(_ config: PartConfig) -> [PlateItem] {
        let base = config.sanitized(), s = Standards.nearest(diameter: base.diameter), k = base.diameter / s.d
        var bolt = base
        bolt.kind = .bolt; bolt.head = .hex; bolt.splitBolt = false; bolt.printMode = .upright
        bolt.holeDiameter = 0; bolt.drive = .none
        bolt.headDiameter = s.hexAF * k; bolt.headHeight = Swift.max(2, s.hexK * k)
        bolt.length = Swift.max(10, 3 * base.diameter); bolt.threadLength = bolt.length
        var items = [PlateItem(config: bolt, label: "Fit test bolt")]
        for clr in fitClearances {
            var nut = base
            nut.kind = .nut; nut.nut = .hex; nut.clearance = clr; nut.nutChamfer = true; nut.flatBottom = false
            nut.nutAF = s.hexAF * k
            nut.nutHeight = Swift.max(base.pitch * 3, Swift.min(s.nutM * k, 0.9 * base.diameter))
            items.append(PlateItem(config: nut, label: String(format: "Nut c=%.2f", clr)))
        }
        return items
    }
    /// Builds the printable mesh. Z = 0 is the print bed; bolts print head-down.
    public static func generate(_ config: PartConfig) -> Mesh {
        let c = config.sanitized()
        switch c.kind {
        case .bolt: return c.splitBolt ? SplitBolt.merged(SplitBolt.build(c)) : BoltBuilder.build(c)
        case .nut: return NutBuilder.build(c)
        case .washer: return WasherBuilder.build(c)
        }
    }

    /// The separate printable shells, each in print pose with its corner at x = 0, y = 0 (the plate places each one).
    /// Only a split bolt has more than one.
    public static func generateParts(_ config: PartConfig) -> [(name: String, mesh: Mesh)] {
        let c = config.sanitized()
        if c.kind == .bolt && c.splitBolt { return SplitBolt.build(c) }
        return [("Part", generate(config))]
    }

    /// Human-readable notes about values that were changed to keep the part valid, plus size warnings.
    public static func warnings(_ config: PartConfig) -> [String] {
        let c = config.sanitized()
        var w: [String] = []
        func note(_ name: String, _ a: Double, _ b: Double) {
            if abs(a - b) > 1e-6 { w.append("\(name) adjusted \(fmt(a)) → \(fmt(b)) mm to keep the part valid") }
        }
        switch config.kind {
        case .bolt:
            note("Diameter", config.diameter, c.diameter)
            note("Pitch", config.pitch, c.pitch)
            note("Length", config.length, c.length)
            note("Thread length", config.threadLength, c.threadLength)
            note("Head size", config.headDiameter, c.headDiameter)
            note("Head height", config.headHeight, c.headHeight)
            if config.head.supportsDrive && config.drive != .none {
                note("Drive size", config.driveSize, c.driveSize)
                note("Drive depth", config.driveDepth, c.driveDepth)
                if config.drive == .slot {
                    w.append("Slots are blind (they stop 0.6 mm short of the edge), so the head stays in one piece")
                }
            }
            if config.head == .knurledThumb {
                note("Knurl depth", config.knurlDepth, c.knurlDepth)
                if config.knurlCount != c.knurlCount { w.append("Knurl count adjusted \(config.knurlCount) → \(c.knurlCount)") }
            }
            if config.head == .wing { note("Wing thickness", config.wingThickness, c.wingThickness) }
            if c.splitBolt {
                w.append("Split bolt: the drive recess, center hole and flat print mode are left out. The pins take their place.")
                let sk = BoltBuilder.skeleton(c)
                let p = SplitBolt.plan(c, sk)
                if let why = p.reason { w.append("\(why): the halves are made without pin holes or pins.") }
                else if p.holes.count == 1 { w.append("The bolt is short, so only one pin hole fits.") }
                note("Pin diameter", config.pinDiameter, c.pinDiameter)
            } else {
                note("Hole", config.holeDiameter, c.holeDiameter)
            }
            if c.printMode == .flat {
                note("Flat cut depth", config.flatCut, c.flatCut)
                if let h = BoltBuilder.flatDistance(c) {
                    let t = ThreadSpec(diameter: c.diameter, pitch: c.pitch)
                    if h >= t.rMajor - 0.02 {
                        w.append("The flat cannot reach the shaft because the drive or hole needs the room. The bolt would rest on the head only. Use a hex head, a smaller drive or a smaller hole.")
                    } else if h < t.rMinor {
                        w.append("The flat is cut below the thread root, so the core is thinner on that side.")
                    }
                }
            }
            let seg = Double(BoltBuilder.segments(c))
            let rings = c.threadLength / (c.pitch / seg)
            if rings * seg * 2 > 1_500_000 {
                w.append("Very fine pitch on a long thread: large mesh, slow preview and a big STL file")
            }
        case .nut:
            note("Diameter", config.diameter, c.diameter)
            note("Pitch", config.pitch, c.pitch)
            note(config.nut.sizeLabel, config.nutAF, c.nutAF)
            note("Height", config.nutHeight, c.nutHeight)
            if config.nut == .flange {
                note("Flange diameter", config.nutFlangeD, c.nutFlangeD)
                note("Flange thickness", config.nutFlangeT, c.nutFlangeT)
            }
            if config.nut == .wing { note("Wing thickness", config.nutWingThickness, c.nutWingThickness) }
            if config.nut == .knurledThumb { note("Knurl depth", config.nutKnurlDepth, c.nutKnurlDepth) }
            if config.nut == .starKnob { note("Star depth", config.nutStarDepth, c.nutStarDepth) }
            if c.nutHeight < c.pitch * 2 { w.append("Nut is thinner than two thread pitches; it may strip easily") }
        case .washer:
            note("Inner diameter", config.washerInner, c.washerInner)
            note("Outer diameter", config.washerOuter, c.washerOuter)
            note("Thickness", config.washerThickness, c.washerThickness)
            note("Chamfer", config.washerChamfer, c.washerChamfer)
        }
        if config.kind != .washer {
            if c.clearance < 0.15 {
                w.append("Clearance below 0.15 mm will likely fuse bolt and nut when printed. Print the fit test strip.")
            } else if c.clearance < 0.25 {
                w.append("Clearance under 0.25 mm may be snug on FDM printers. Print the fit test strip to find your value.")
            } else if c.clearance > 0.65 {
                w.append("Clearance above 0.65 mm will likely make the nut loose.")
            }
            if c.pitch < 1 && c.clearance < 0.25 {
                w.append("Fine pitch threads need more clearance on FDM printers (try 0.3 mm or more).")
            }
        }
        return w
    }

    public static func suggestedFileName(_ config: PartConfig) -> String {
        let c = config.sanitized()
        let size = "M\(fmt(c.diameter))x\(fmt(c.pitch))"
        let hand = c.leftHand ? "-LH" : ""
        switch c.kind {
        case .bolt:
            let head = c.head.rawValue.lowercased().replacingOccurrences(of: " ", with: "-")
            let mode = c.splitBolt ? "-split" : (c.printMode == .flat ? "-flat" : "")
            return "\(size)\(hand)-\(head)-bolt-\(fmt(c.length))mm\(mode)"
        case .nut:
            let n = c.nut.rawValue.lowercased()
                .replacingOccurrences(of: " ", with: "-")
                .replacingOccurrences(of: "(", with: "")
                .replacingOccurrences(of: ")", with: "")
            return "\(size)\(hand)-\(n)-nut"
        case .washer:
            let shape = c.washerShape == .square ? "-square" : ""
            return "washer\(shape)-\(fmt(c.washerInner))x\(fmt(c.washerOuter))x\(fmt(c.washerThickness))"
        }
    }

    static func fmt(_ x: Double) -> String { String(format: "%g", (x * 1000).rounded() / 1000) }
}
