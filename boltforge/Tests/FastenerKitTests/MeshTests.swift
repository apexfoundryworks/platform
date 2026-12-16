import XCTest
@testable import FastenerKit

final class MeshTests: XCTestCase {
    private func check(_ c: PartConfig, file: StaticString = #filePath, line: UInt = #line) -> Mesh {
        let m = Fastener.generate(c)
        XCTAssertGreaterThan(m.triangleCount, 100, file: file, line: line)
        XCTAssertEqual(m.edgeImbalance(), 0, "mesh must be closed and consistently oriented", file: file, line: line)
        XCTAssertGreaterThan(m.signedVolume, 0, "normals must point outward", file: file, line: line)
        return m
    }

    func testHexBolt() { _ = check(PartConfig()) }

    func testPartialThreadLeftHand() {
        var c = PartConfig(); c.leftHand = true; c.threadLength = 12
        _ = check(c)
    }

    func testSocketCapWithHole() {
        var c = PartConfig(); c.head = .socketCap
        c.applyStandard(Standards.metric.first { $0.name == "M10" }!, fine: false)
        c.holeDiameter = 3
        _ = check(c)
    }

    func testThreadedRodRounded() {
        var c = PartConfig(); c.head = .threadedRod; c.profile = .rounded; c.length = 40
        _ = check(c)
    }

    func testNuts() {
        var c = PartConfig(); c.kind = .nut
        _ = check(c)
        c.flatBottom = true; c.nutChamfer = true
        _ = check(c)
        c.nutChamfer = false
        _ = check(c)
        c.nut = .thin; c.nutHeight = 4
        _ = check(c)
    }

    func testWasherVolume() {
        var c = PartConfig(); c.kind = .washer; c.washerChamfer = 0
        let m = check(c)
        let expected = Double.pi * (pow(c.washerOuter / 2, 2) - pow(c.washerInner / 2, 2)) * c.washerThickness
        XCTAssertEqual(m.signedVolume, expected, accuracy: expected * 0.01)   // 48-gon vs circle
    }

    func testAllMetricSizesBuild() {
        for s in Standards.metric {
            var c = PartConfig(); c.applyStandard(s, fine: false); c.length = 20; c.threadLength = 20
            _ = check(c)
            c.kind = .nut
            _ = check(c)
        }
    }

    func testSTLSize() {
        let m = Fastener.generate(PartConfig())
        XCTAssertEqual(m.binarySTL().count, 84 + 50 * m.triangleCount)
    }
}

final class FlatModeTests: XCTestCase {
    func testFlatBoltsLieOnTheBed() {
        for head in [HeadStyle.hex, .socketCap, .threadedRod] {
            var c = PartConfig(); c.head = head; c.printMode = .flat
            c.applyStandard(Standards.metric.first { $0.name == "M10" }!, fine: false)
            c.length = 25; c.threadLength = 25
            let m = Fastener.generate(c)
            XCTAssertEqual(m.edgeImbalance(), 0)
            XCTAssertGreaterThan(m.signedVolume, 0)
            let b = m.bounds!
            XCTAssertEqual(b.min.z, 0, accuracy: 1e-6, "flat side must sit exactly on the bed")
            XCTAssertGreaterThanOrEqual(b.max.x - b.min.x, 25 - 1e-6, "axis should run along X")
        }
    }

    func testFlatWithCenterHole() {
        var c = PartConfig(); c.printMode = .flat; c.holeDiameter = 3; c.leftHand = true; c.threadLength = 14
        let m = Fastener.generate(c)
        XCTAssertEqual(m.edgeImbalance(), 0)
        XCTAssertGreaterThan(m.signedVolume, 0)
    }
}

final class Phase2HeadTests: XCTestCase {
    private func make(_ head: HeadStyle, _ drive: DriveStyle, size: String = "M8") -> PartConfig {
        var c = PartConfig()
        c.head = head
        c.drive = drive
        c.applyStandard(Standards.metric.first { $0.name == size }!, fine: false)
        c.length = 6
        c.threadLength = 6
        return c
    }

    private func assertSolid(_ c: PartConfig, _ label: String, file: StaticString = #filePath, line: UInt = #line) {
        let m = Fastener.generate(c)
        XCTAssertEqual(m.edgeImbalance(), 0, "\(label): mesh must be closed", file: file, line: line)
        XCTAssertGreaterThan(m.signedVolume, 0, "\(label): normals must point outward", file: file, line: line)
    }

    func testEveryHeadWithEveryDrive() {
        for head in HeadStyle.allCases where head.supportsDrive {
            for drive in DriveStyle.allCases {
                assertSolid(make(head, drive), "\(head) / \(drive)")
            }
        }
    }

    func testHandHeadsAndRod() {
        for head in [HeadStyle.knurledThumb, .wing, .hex, .threadedRod] {
            assertSolid(make(head, .none), "\(head)")
        }
    }

    func testSmallAndLargeSizes() {
        for size in ["M2", "M3", "M5", "M24"] {
            for head in HeadStyle.allCases {
                assertSolid(make(head, .hexKey, size: size), "\(head) \(size)")
            }
        }
    }

    func testFlatModeForNewHeads() {
        for head in HeadStyle.allCases {
            var c = make(head, .torx)
            c.printMode = .flat
            let m = Fastener.generate(c)
            XCTAssertEqual(m.edgeImbalance(), 0, "\(head)")
            XCTAssertGreaterThan(m.signedVolume, 0, "\(head)")
            XCTAssertEqual(m.bounds!.min.z, 0, accuracy: 1e-6, "\(head) must sit on the bed")
        }
    }

    func testOddCombinations() {
        var c = make(.button, .phillips)
        c.leftHand = true; c.profile = .rounded; c.holeDiameter = 2
        assertSolid(c, "button LH rounded hole")
        c = make(.countersunk, .slot)
        c.threadLength = 3
        assertSolid(c, "countersunk partial thread")
        c = make(.wing, .none)
        c.holeDiameter = 3
        assertSolid(c, "wing with hole")
        c = make(.setScrew, .torx)
        c.holeDiameter = 1.5
        assertSolid(c, "set screw torx hole")
    }

    func testAbsurdValuesAreClamped() {
        for head in HeadStyle.allCases {
            var c = make(head, .torx)
            c.headDiameter = 500; c.headHeight = 0.01; c.driveSize = 99; c.driveDepth = 99
            c.knurlCount = 1; c.knurlDepth = 50; c.wingThickness = 99
            assertSolid(c, "\(head) absurd")
        }
    }
}

final class Phase2NutTests: XCTestCase {
    private func make(_ style: NutStyle, size: String = "M8") -> PartConfig {
        var c = PartConfig()
        c.kind = .nut
        c.nut = style
        c.applyStandard(Standards.metric.first { $0.name == size }!, fine: false)
        return c
    }

    private func assertSolid(_ c: PartConfig, _ label: String, file: StaticString = #filePath, line: UInt = #line) {
        let m = Fastener.generate(c)
        XCTAssertEqual(m.edgeImbalance(), 0, "\(label): mesh must be closed", file: file, line: line)
        XCTAssertGreaterThan(m.signedVolume, 0, "\(label): normals must point outward", file: file, line: line)
    }

    func testEveryNutStyle() {
        for style in NutStyle.allCases {
            for size in ["M3", "M8", "M24"] {
                assertSolid(make(style, size: size), "\(style) \(size)")
            }
        }
    }

    func testNutOptions() {
        for style in NutStyle.allCases {
            var c = make(style)
            c.nutChamfer = false
            assertSolid(c, "\(style) no chamfer")
            c = make(style)
            c.flatBottom = true
            assertSolid(c, "\(style) flat bottom")
            c = make(style)
            c.leftHand = true; c.profile = .rounded
            assertSolid(c, "\(style) LH rounded")
        }
    }

    func testCapNutIsBlind() {
        // A blind bore means nothing passes through: the dome apex is at full height.
        let c = make(.cap)
        let m = Fastener.generate(c)
        XCTAssertEqual(m.bounds!.max.z, c.nutHeight, accuracy: 1e-6)
    }

    func testAbsurdNutValuesAreClamped() {
        for style in NutStyle.allCases {
            var c = make(style)
            c.nutAF = 1; c.nutHeight = 0.01; c.nutFlangeD = 1; c.nutFlangeT = 99
            c.nutWingThickness = 99; c.nutKnurlCount = 1; c.nutKnurlDepth = 50
            c.nutStarPoints = 1; c.nutStarDepth = 99
            assertSolid(c, "\(style) absurd")
        }
    }
}

final class Phase2PlateTests: XCTestCase {
    private func partMesh(_ f: (inout PartConfig) -> Void) -> Mesh {
        var c = PartConfig()
        f(&c)
        c.applyStandard(Standards.metric.first { $0.name == "M8" }!, fine: false)
        return Fastener.generate(c)
    }

    func testSquareWasher() {
        var c = PartConfig(); c.kind = .washer; c.washerShape = .square
        let m = Fastener.generate(c)
        XCTAssertEqual(m.edgeImbalance(), 0)
        XCTAssertGreaterThan(m.signedVolume, 0)
        let b = m.bounds!
        XCTAssertEqual(b.max.x - b.min.x, c.washerOuter, accuracy: 1e-6, "square washer side length")
    }

    func testArrangeTenPartsWithoutOverlap() {
        let sizes: [(w: Double, h: Double)] = [(32, 13), (32, 13), (15, 13), (15, 13), (16, 16), (16, 16), (40, 14), (13, 40), (20, 20), (9, 9)]
        let (slots, fits) = Plate.arrange(sizes: sizes, settings: PlateSettings())
        XCTAssertTrue(fits)
        for (i, a) in slots.enumerated() {
            XCTAssertGreaterThanOrEqual(a.x, 0); XCTAssertGreaterThanOrEqual(a.y, 0)
            XCTAssertLessThanOrEqual(a.x + a.w, 256 + 1e-6); XCTAssertLessThanOrEqual(a.y + a.h, 256 + 1e-6)
            for b in slots[(i + 1)...] {
                let overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
                XCTAssertFalse(overlap)
            }
        }
    }

    func testOversizedPartIsReportedAsNotFitting() {
        let (_, fits) = Plate.arrange(sizes: [(300, 20)], settings: PlateSettings())
        XCTAssertFalse(fits)
    }

    func testPlateBuildStaysClosedAndOnTheBed() {
        let bolt = partMesh { $0.length = 20; $0.threadLength = 20 }
        let nut = partMesh { $0.kind = .nut }
        let build = Plate.build(parts: [("bolt", bolt), ("nut", nut), ("nut2", nut)], settings: PlateSettings())
        XCTAssertTrue(build.fits)
        let m = build.merged
        XCTAssertEqual(m.edgeImbalance(), 0)
        XCTAssertGreaterThan(m.signedVolume, 0)
        let b = m.bounds!
        XCTAssertEqual(b.min.z, 0, accuracy: 1e-9)
        XCTAssertGreaterThanOrEqual(b.min.x, 0); XCTAssertLessThanOrEqual(b.max.x, 256)
        XCTAssertGreaterThanOrEqual(b.min.y, 0); XCTAssertLessThanOrEqual(b.max.y, 256)
        XCTAssertEqual(m.signedVolume, bolt.signedVolume + 2 * nut.signedVolume, accuracy: 1e-6 * m.signedVolume)
    }

    func testThreeMFPackage() {
        let nut = partMesh { $0.kind = .nut }
        let data = ThreeMF.data(parts: [("nut", nut)], colorHex: "#C7CCD6")
        XCTAssertEqual(Array(data.prefix(2)), [0x50, 0x4B])   // "PK"
        let text = String(decoding: data, as: UTF8.self)
        XCTAssertTrue(text.contains("3D/3dmodel.model"))
        XCTAssertTrue(text.contains("unit=\"millimeter\""))
        XCTAssertTrue(text.contains("displaycolor=\"#C7CCD6\""))
    }

    func testPresetRoundTripAndOldFiles() throws {
        var c = PartConfig()
        c.head = .wing; c.drive = .torx; c.diameter = 10; c.nut = .starKnob; c.washerShape = .square
        let item = PlateItem(config: c, count: 3, label: "test")
        let p = PresetFile(name: "x", config: c, system: "Custom", sizeName: "M10", fine: true, partialThread: true,
                           colorHex: "#112233", plate: [item], plateSettings: PlateSettings())
        let back = try PresetFile.load(p.jsonData())
        XCTAssertEqual(back.config, c)
        XCTAssertEqual(back.plate.first?.count, 3)
        XCTAssertEqual(back.colorHex, "#112233")
        XCTAssertTrue(back.fine)

        // A file from an older version (fewer keys) still loads, with defaults for the rest.
        let old = #"{"format":"BoltForgePreset","version":1,"config":{"diameter":6}}"#.data(using: .utf8)!
        let o = try PresetFile.load(old)
        XCTAssertEqual(o.config.diameter, 6)
        XCTAssertEqual(o.config.pitch, PartConfig().pitch)

        XCTAssertThrowsError(try PresetFile.load(#"{"hello":1}"#.data(using: .utf8)!))
    }
}

final class Phase2SplitTests: XCTestCase {
    private func split(_ d: Double, _ pitch: Double, _ head: HeadStyle, length: Double = 30, thread: Double? = nil,
                       left: Bool = false, rounded: Bool = true) -> PartConfig {
        var c = PartConfig()
        c.kind = .bolt; c.head = head
        c.applyStandard(Standards.nearest(diameter: d), fine: false)
        c.pitch = pitch
        c.length = length; c.threadLength = thread ?? length
        c.leftHand = left; c.profile = rounded ? .rounded : .iso
        c.splitBolt = true
        return c
    }

    func testHalvesAndPinsAreClosed() {
        for head in [HeadStyle.hex, .socketCap, .button, .countersunk, .pan, .knurledThumb, .wing, .threadedRod] {
            let parts = Fastener.generateParts(split(8, 1.25, head))
            XCTAssertEqual(parts.count, 4, "\(head)")
            for p in parts {
                XCTAssertEqual(p.mesh.edgeImbalance(), 0, "\(head) \(p.name)")
                XCTAssertGreaterThan(p.mesh.signedVolume, 0, "\(head) \(p.name)")
                XCTAssertEqual(p.mesh.bounds!.min.z, 0, accuracy: 1e-9)
            }
        }
    }

    func testHalvesPlusHolesEqualWholeBolt() {
        let c = split(10, 1.5, .hex, length: 36)
        var whole = c; whole.splitBolt = false
        let full = Fastener.generate(whole).signedVolume
        let parts = Fastener.generateParts(c)
        let halves = parts[0].mesh.signedVolume + parts[1].mesh.signedVolume
        let sk = BoltBuilder.skeleton(c.sanitized())
        let plan = SplitBolt.plan(c.sanitized(), sk)
        let holes = Double(plan.holes.count) * 2 * Double.pi * plan.rho * plan.rho * plan.depth
        XCTAssertEqual(halves, full - holes, accuracy: 0.012 * full)
    }

    func testPinsFitTheHoles() {
        let c = split(8, 1.25, .hex).sanitized()
        let p = SplitBolt.plan(c, BoltBuilder.skeleton(c))
        XCTAssertEqual(p.holes.count, 2)
        XCTAssertLessThan(p.pinLength, 2 * p.depth)
        XCTAssertEqual(p.rho - p.pinDiameter / 2, c.pinClearance, accuracy: 1e-12)
    }

    func testSmallBoltHasNoPins() {
        let parts = Fastener.generateParts(split(3, 0.5, .hex, length: 12))
        XCTAssertEqual(parts.count, 2)
        for p in parts { XCTAssertEqual(p.mesh.edgeImbalance(), 0); XCTAssertGreaterThan(p.mesh.signedVolume, 0) }
        XCTAssertFalse(Fastener.warnings(split(3, 0.5, .hex, length: 12)).isEmpty)
    }

    func testLeftHandPartialThread() {
        let parts = Fastener.generateParts(split(8, 1.25, .hex, length: 40, thread: 12, left: true, rounded: false))
        XCTAssertEqual(parts.count, 4)
        for p in parts { XCTAssertEqual(p.mesh.edgeImbalance(), 0, p.name) }
    }

    func testMergedLayoutAndPlate() {
        let c = split(8, 1.25, .hex)
        let m = Fastener.generate(c)
        XCTAssertEqual(m.edgeImbalance(), 0)
        XCTAssertEqual(m.bounds!.min.z, 0, accuracy: 1e-9)
        let plate = Plate.build(parts: Fastener.generateParts(c), settings: PlateSettings())
        XCTAssertTrue(plate.fits)
        XCTAssertEqual(plate.parts.count, 4)
        XCTAssertEqual(Fastener.suggestedFileName(c).hasSuffix("-split"), true)
    }
}
