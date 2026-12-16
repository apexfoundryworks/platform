import SwiftUI
import AppKit
import UniformTypeIdentifiers
import FastenerKit

enum SizeSystem: String, CaseIterable, Identifiable {
    case metric = "Metric"
    case imperial = "Imperial"
    case custom = "Custom"
    var id: String { rawValue }
}

enum AppMode: String, CaseIterable, Identifiable {
    case part = "Part"
    case plate = "Plate"
    var id: String { rawValue }
}

/// Everything that changes the plate layout.
private struct PlateKey: Hashable {
    var mode: AppMode
    var items: [PlateItem]
    var settings: PlateSettings
}

struct ContentView: View {
    @StateObject private var thumbs = ThumbnailStore()
    @AppStorage("partColorHex") private var colorHex = HexColor.defaultHex

    @State private var config = ContentView.savedConfig()
    @State private var system: SizeSystem = .metric
    @State private var sizeName = "M8"
    @State private var fine = false
    @State private var partialThread = false

    @State private var mesh: Mesh?
    @State private var buffers: PreviewBuffers?
    @State private var version = 0
    @State private var resetToken = 0
    @State private var printOrientation = false
    @State private var generating = false
    @State private var warnings: [String] = []
    @State private var status = ""
    @State private var launchColorHex: String?

    @State private var mode: AppMode = .part
    @State private var plate: [PlateItem] = []
    @State private var showDetails = false
    @State private var material: PrintMaterial = PrintMaterial(rawValue: UserDefaults.standard.string(forKey: "bf.material") ?? "") ?? .plaPlus
    @State private var plateSettings = PlateSettings()
    @State private var plateBuild: PlateBuild?
    @State private var plateGenerating = false
    /// True while a preset is being applied, so the style / size handlers do not overwrite the loaded values.
    @State private var loadingPreset = false

    private let columns = [GridItem(.adaptive(minimum: 88), spacing: 8)]
    private var isFlat: Bool { config.kind == .bolt && (config.printMode == .flat || config.splitBolt) }
    private var entries: [SizeEntry] { system == .imperial ? Standards.imperial : Standards.metric }

    var body: some View {
        HSplitView {
            controls
                .frame(minWidth: 390, idealWidth: 430, maxWidth: 540)
            Group {
                if mode == .part { preview } else { platePreview }
            }
            .frame(minWidth: 480)
        }
        .task(id: config) { await regenerate() }
        .task(id: PlateKey(mode: mode, items: plate, settings: plateSettings)) { await regeneratePlate() }
        .onAppear {
            if launchColorHex == nil { launchColorHex = colorHex }
            thumbs.prepare(color: HexColor.nsColor(colorHex))
        }
        .task(id: colorHex) {
            try? await Task.sleep(nanoseconds: 60_000_000)
            if Task.isCancelled { return }
            await MainActor.run { thumbs.setColor(HexColor.nsColor(colorHex)) }
        }
    }

    // MARK: - Controls

    private var controls: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Picker("Mode", selection: $mode) {
                        ForEach(AppMode.allCases) { Text($0 == .plate ? "Plate (\(plateCount))" : $0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()

                    Menu("Presets") {
                        Button("Save preset…") { savePreset() }
                        Button("Load preset…") { loadPreset() }
                    }
                    .fixedSize()
                    .help("Save or load the part, size selection, color and plate as a JSON file")
                }

                if mode == .plate {
                    plateControls
                } else {
                partControls
                }
            }
            .padding(14)
        }
    }

    private var partControls: some View {
        VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Picker("Part", selection: $config.kind) {
                        ForEach(PartKind.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                    .onChange(of: config.kind) { _ in config.applyWasher() }

                    Button("Reset all") { resetAll() }
                        .keyboardShortcut("r", modifiers: [.command, .shift])
                        .help("Put every value, the size selection and the color back to how they were when the app started (⇧⌘R)")
                }

                GroupBox(label: Text("Color").font(.headline)) {
                    VStack(alignment: .leading, spacing: 4) {
                        ColorField(hex: $colorHex)
                        Text("Display only: tints the pictures and the 3D preview. STL files carry no color.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                    .padding(6)
                }

                sizeBox

                switch config.kind {
                case .bolt: boltControls
                case .nut: nutControls
                case .washer: washerControls
                }
        }
    }

    private var sizeBox: some View {
        GroupBox(label: Text("Size & thread").font(.headline)) {
            VStack(alignment: .leading, spacing: 8) {
                Picker("System", selection: $system) {
                    ForEach(SizeSystem.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .onChange(of: system) { _ in if !loadingPreset { systemChanged() } }

                if system != .custom {
                    Picker("Size", selection: $sizeName) {
                        ForEach(entries) { Text($0.name).tag($0.name) }
                    }
                    .onChange(of: sizeName) { _ in if !loadingPreset { applySelection() } }

                    Picker("Pitch", selection: $fine) {
                        Text("Coarse").tag(false)
                        Text(system == .imperial ? "Fine (UNF)" : "Fine").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: fine) { _ in if !loadingPreset { applySelection() } }
                }

                NumField(label: "Diameter", value: $config.diameter)
                    .onChange(of: config.diameter) { _ in config.applyWasher() }
                NumField(label: "Pitch", value: $config.pitch)
                Toggle("Left-hand thread", isOn: $config.leftHand)
                Picker("Profile", selection: $config.profile) {
                    ForEach(ThreadProfile.allCases) { Text($0.rawValue).tag($0) }
                }
                if config.kind != .washer {
                    Picker("Material", selection: $material) {
                        ForEach(PrintMaterial.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .onChange(of: material) { m in
                        config.clearance = m.clearance; config.pinClearance = m.pinClearance
                        UserDefaults.standard.set(m.rawValue, forKey: "bf.material")
                        UserDefaults.standard.set(m.clearance, forKey: "bf.clearance")
                    }
                    NumField(label: "Nut clearance (radial)", value: $config.clearance)
                        .onChange(of: config.clearance) { v in
                            if v >= 0 && v <= 1 { UserDefaults.standard.set(v, forKey: "bf.clearance") }
                        }
                    Button("Add fit test strip to plate") { addFitStrip() }
                    Text("Prints a short bolt and 7 nuts at clearances 0.15 to 0.45 mm. Pick the one that spins on smoothly and type it above.")
                        .font(.caption).foregroundColor(.secondary)
                }
            }
            .padding(6)
        }
    }

    private var boltControls: some View {
        VStack(alignment: .leading, spacing: 14) {
            GroupBox(label: Text("Head style").font(.headline)) {
                LazyVGrid(columns: columns, spacing: 8) {
                    ForEach(HeadStyle.allCases) { h in
                        StyleCard(title: h.rawValue,
                                  image: thumbs.images[ThumbnailStore.key(head: h)],
                                  selected: config.head == h,
                                  enabled: h.isImplemented) { config.head = h }
                    }
                }
                .padding(4)
                .onChange(of: config.head) { _ in if !loadingPreset { headStyleChanged() } }
            }

            GroupBox(label: Text("Print mode").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    if !config.splitBolt {
                        Picker("Print mode", selection: $config.printMode) {
                            Text("Upright (head down)").tag(PrintMode.upright)
                            Text("Flat (lies on its side)").tag(PrintMode.flat)
                        }
                        .pickerStyle(.segmented)
                        .labelsHidden()
                        if config.printMode == .flat {
                            NumField(label: "Flat cut depth", value: $config.flatCut)
                            Text("A flat is cut along the whole bolt, head included, so it lies on the plate. Only material is removed, so the nut still threads on. A deeper cut gives a wider flat and fewer overhangs, but a thinner core.")
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    Toggle("Split bolt (2 halves + 2 pins)", isOn: $config.splitBolt)
                        .onChange(of: config.splitBolt) { on in
                            if on && !loadingPreset { config.profile = .rounded }
                        }
                    if config.splitBolt {
                        NumField(label: "Pin Ø (0 = automatic)", value: $config.pinDiameter)
                        NumField(label: "Pin clearance (per side)", value: $config.pinClearance)
                        Text("The bolt is cut lengthwise through the axis into two halves that print with the cut face on the bed, plus two loose dowel pins that join them. No drive recess or center hole is possible, because the pins take that place. Thread profile is set to rounded; change it below if you like. Needs roughly M5 or larger for pin holes.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(6)
            }

            GroupBox(label: Text("Bolt dimensions").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    if config.head != .threadedRod && config.head != .setScrew {
                        NumField(label: headSizeLabel, value: $config.headDiameter)
                        NumField(label: "Head height", value: $config.headHeight)
                    }
                    if config.head == .knurledThumb {
                        NumField(label: "Knurl teeth", value: knurlCountBinding, unit: "")
                        NumField(label: "Knurl depth", value: $config.knurlDepth)
                    }
                    if config.head == .wing {
                        NumField(label: "Wing thickness", value: $config.wingThickness)
                    }
                    NumField(label: (config.head == .threadedRod || config.head == .setScrew) ? "Length" : "Length (under head)", value: $config.length)
                        .onChange(of: config.length) { l in if !partialThread && !loadingPreset { config.threadLength = l } }
                    Toggle("Partial thread", isOn: $partialThread)
                        .onChange(of: partialThread) { on in
                            if loadingPreset { return }
                            config.threadLength = on ? max(config.pitch * 3, config.length / 2) : config.length
                        }
                    if partialThread {
                        NumField(label: "Thread length (from tip)", value: $config.threadLength)
                    }
                    if !config.splitBolt {
                        NumField(label: "Center hole Ø (0 = solid)", value: $config.holeDiameter)
                    }
                }
                .padding(6)
            }

            if config.head.supportsDrive && !config.splitBolt {
                GroupBox(label: Text("Drive").font(.headline)) {
                    VStack(alignment: .leading, spacing: 8) {
                        Picker("Drive", selection: $config.drive) {
                            ForEach(DriveStyle.allCases) { Text($0.rawValue).tag($0) }
                        }
                        .onChange(of: config.drive) { _ in if !loadingPreset { config.applyDriveDefaults() } }
                        if config.drive != .none {
                            NumField(label: config.drive.sizeLabel, value: $config.driveSize)
                            NumField(label: "Drive depth", value: $config.driveDepth)
                            if config.drive == .slot {
                                Text("Slots are blind: they stop 0.6 mm short of the rim so the head stays in one piece.")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            Text("The drive faces the print bed, so it prints cleanly with no supports. Defaults scale from the ISO hex key size; type any size.")
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(6)
                }
            }
        }
    }

    private var headSizeLabel: String {
        switch config.head {
        case .hex: return "Head across flats"
        case .wing: return "Wing span"
        default: return "Head diameter"
        }
    }

    private var knurlCountBinding: Binding<Double> {
        Binding(get: { Double(config.knurlCount) },
                set: { config.knurlCount = Int($0.rounded()) })
    }

    private var nutControls: some View {
        VStack(alignment: .leading, spacing: 14) {
            GroupBox(label: Text("Nut style").font(.headline)) {
                LazyVGrid(columns: columns, spacing: 8) {
                    ForEach(NutStyle.allCases) { n in
                        StyleCard(title: n.rawValue,
                                  image: thumbs.images[ThumbnailStore.key(nut: n)],
                                  selected: config.nut == n,
                                  enabled: n.isImplemented) { config.nut = n }
                    }
                }
                .padding(4)
                .onChange(of: config.nut) { _ in if !loadingPreset { nutStyleChanged() } }
            }

            GroupBox(label: Text("Nut dimensions").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    NumField(label: config.nut.sizeLabel, value: $config.nutAF)
                    NumField(label: config.nut == .cap ? "Total height" : "Height", value: $config.nutHeight)
                    if config.nut == .flange {
                        NumField(label: "Flange diameter", value: $config.nutFlangeD)
                        NumField(label: "Flange thickness", value: $config.nutFlangeT)
                    }
                    if config.nut == .wing {
                        NumField(label: "Wing thickness", value: $config.nutWingThickness)
                    }
                    if config.nut == .knurledThumb {
                        NumField(label: "Knurl teeth", value: nutKnurlCountBinding, unit: "")
                        NumField(label: "Knurl depth", value: $config.nutKnurlDepth)
                    }
                    if config.nut == .starKnob {
                        NumField(label: "Points", value: nutStarPointsBinding, unit: "")
                        NumField(label: "Notch depth", value: $config.nutStarDepth)
                    }
                    if config.nut.hasFlats {
                        Toggle("Chamfered corners", isOn: $config.nutChamfer)
                        Toggle("Flat bottom (no chamfer on the bed side)", isOn: $config.flatBottom)
                            .disabled(!config.nutChamfer)
                    }
                    if config.nut == .cap {
                        Text("The thread is a blind bore under a domed top. The dome end prints last, so the bed side is the open end.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if config.nut == .wing {
                        Text("The wide edges of the wings sit on the plate, so the nut prints with no supports.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(6)
            }
        }
    }

    private var nutKnurlCountBinding: Binding<Double> {
        Binding(get: { Double(config.nutKnurlCount) },
                set: { config.nutKnurlCount = Int($0.rounded()) })
    }

    private var nutStarPointsBinding: Binding<Double> {
        Binding(get: { Double(config.nutStarPoints) },
                set: { config.nutStarPoints = Int($0.rounded()) })
    }

    private var washerControls: some View {
        GroupBox(label: Text("Washer").font(.headline)) {
            VStack(alignment: .leading, spacing: 8) {
                Picker("Shape", selection: $config.washerShape) {
                    ForEach(WasherShape.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                Picker("Size", selection: $config.washerSize) {
                    ForEach(WasherSize.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .onChange(of: config.washerSize) { _ in config.applyWasher() }

                Group {
                    NumField(label: "Inner diameter", value: $config.washerInner)
                    NumField(label: config.washerShape == .square ? "Side length" : "Outer diameter", value: $config.washerOuter)
                    NumField(label: "Thickness", value: $config.washerThickness)
                }
                .disabled(config.washerSize != .custom)

                NumField(label: "Edge chamfer", value: $config.washerChamfer)
                if config.washerSize != .custom {
                    Text("Sizes follow ISO 7092 / 7089 / 7093 for the bolt diameter. Choose Custom to type any width and height.")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }
            .padding(6)
        }
    }

    // MARK: - Preview

    private var preview: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .topTrailing) {
                SceneContainer(buffers: buffers, version: version,
                               printOrientation: printOrientation || isFlat,
                               resetToken: resetToken, colorHex: colorHex)
                if generating {
                    ProgressView().controlSize(.small).padding(12)
                }
            }
            Divider()
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(partSummaryText).font(.caption.weight(.medium))
                    DisclosureGroup("Details", isExpanded: $showDetails) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(statsText).font(.caption.monospacedDigit())
                            if let d = partDetailsText {
                                Text(d).font(.caption).foregroundColor(.secondary)
                            }
                        }
                    }
                    .font(.caption)
                    ForEach(warnings, id: \.self) { w in
                        Text("⚠︎ " + w).font(.caption).foregroundColor(.orange)
                    }
                    if !status.isEmpty {
                        Text(status).font(.caption).foregroundColor(.secondary)
                    }
                    Text("BoltForge v\(Fastener.version)").font(.caption2).foregroundColor(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 6) {
                    HStack {
                        Toggle("Print orientation", isOn: $printOrientation)
                            .toggleStyle(.checkbox)
                            .disabled(isFlat)
                            .help(isFlat ? "Flat mode always shows the exact print pose" : "Show the part exactly as it sits on the bed")
                        Button("Reset view") { resetToken += 1 }
                    }
                    HStack {
                        Button("Add to plate") { addToPlate() }
                            .disabled(plateCount >= Plate.maxParts)
                            .help("Put this part on the plate (up to \(Plate.maxParts) parts)")
                        Button("Export 3MF…") { export3MF() }
                            .disabled(mesh == nil || generating)
                        Button("Export STL…") { exportSTL() }
                            .keyboardShortcut("e", modifiers: .command)
                            .disabled(mesh == nil || generating)
                    }
                }
            }
            .padding(10)
        }
    }

    /// Rough numbers: filament is 1.75 mm; time = layers (0.2 mm) x (4 s + 2 s per part) + volume / 8 mm³/s.
    private func usageText(volumeCm3: Double, height: Double, parts: Int) -> String {
        let u = usage(volumeCm3: volumeCm3, height: height, parts: parts)
        return String(format: "%.1f g %@ · %.2f m filament · print time ≈ ", u.grams, material.rawValue, u.metres) + u.time + " (rough, solid)"
    }

    /// One short line: "M8 × 30 bolt · 2.5 g · ≈ 22 min · ✓ fits plate". The rest sits under Details.
    private var partSummaryText: String {
        guard let mesh, let b = mesh.bounds else { return "Generating…" }
        let c = config
        let name: String
        switch c.kind {
        case .washer: name = String(format: "Washer %g mm", c.diameter)
        case .bolt: name = String(format: "M%g × %g bolt", c.diameter, c.length)
        case .nut: name = String(format: "M%g nut", c.diameter)
        }
        let dx = b.max.x - b.min.x, dy = b.max.y - b.min.y
        let fits = (dx <= plateSettings.width && dy <= plateSettings.depth) || (dy <= plateSettings.width && dx <= plateSettings.depth)
        let u = usage(volumeCm3: mesh.signedVolume / 1000, height: b.max.z - b.min.z, parts: c.splitBolt ? 4 : 1)
        return String(format: "%@ · %.1f g · ≈ %@", name, u.grams, u.time) + (fits ? " · ✓ fits plate" : " · ✗ too big for the plate")
    }

    private var plateSummaryText: String {
        guard let pb = plateBuild, !pb.parts.isEmpty else { return String(format: "%d parts on the plate", plateCount) }
        var vol = 0.0, height = 0.0
        for p in pb.parts {
            vol += p.mesh.signedVolume / 1000
            if let b = p.mesh.bounds { height = Swift.max(height, b.max.z - b.min.z) }
        }
        let u = usage(volumeCm3: vol, height: height, parts: pb.parts.count)
        return String(format: "%d on plate · %.1f g · ≈ %@", plateCount, u.grams, u.time) + (pb.fits ? " · ✓ fits" : " · ✗ not everything fits")
    }

    private func usage(volumeCm3: Double, height: Double, parts: Int) -> (grams: Double, metres: Double, time: String) {
        let mm3 = volumeCm3 * 1000
        let mins = ((height / 0.2) * (4 + 2 * Double(parts)) + mm3 / 8) / 60
        let time = mins < 60
            ? "\(Int(Swift.max(1, mins.rounded()))) min"
            : "\(Int(mins / 60)) h \(Int(mins.truncatingRemainder(dividingBy: 60).rounded())) min"
        return (volumeCm3 * material.density, mm3 / 2.405 / 1000, time)
    }

    private var partDetailsText: String? {
        guard let mesh, let b = mesh.bounds else { return nil }
        let c = config
        var s: String
        if c.kind == .washer {
            s = String(format: "Washer %g mm", c.diameter)
        } else {
            s = String(format: "Ø%g × %g pitch · %@", c.diameter, c.pitch, c.leftHand ? "left-hand" : "right-hand")
            if c.kind == .bolt {
                s += String(format: " · %g mm long, thread %@", c.length, c.threadLength >= c.length ? "full" : String(format: "%g mm", c.threadLength))
            }
        }
        s += String(format: " · nut clearance %.2f", c.clearance)
        let dx = b.max.x - b.min.x, dy = b.max.y - b.min.y
        let fits = (dx <= plateSettings.width && dy <= plateSettings.depth) || (dy <= plateSettings.width && dx <= plateSettings.depth)
        s += " · " + usageText(volumeCm3: mesh.signedVolume / 1000, height: b.max.z - b.min.z, parts: c.splitBolt ? 4 : 1)
        s += fits ? " · ✓ fits the plate" : " · ✗ too big for the plate"
        return s
    }

    private var plateDetailsText: String? {
        guard let pb = plateBuild, !pb.parts.isEmpty else { return nil }
        var vol = 0.0, height = 0.0
        for p in pb.parts {
            vol += p.mesh.signedVolume / 1000
            if let b = p.mesh.bounds { height = Swift.max(height, b.max.z - b.min.z) }
        }
        return usageText(volumeCm3: vol, height: height, parts: pb.parts.count) + (pb.fits ? " · ✓ everything fits" : " · ✗ not everything fits")
    }

    private var statsText: String {
        guard let mesh, let b = mesh.bounds else { return "Generating…" }
        return String(format: "%d triangles · %.1f × %.1f × %.1f mm",
                      mesh.triangleCount, b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
    }

    // MARK: - Actions

    /// Everything back to the state at launch: default part (M8 coarse hex bolt), metric, color, view and status.
    /// A default config using the clearance the user last chose for their printer.
    static func savedConfig() -> PartConfig {
        var c = PartConfig()
        let d = UserDefaults.standard
        if let m = PrintMaterial(rawValue: d.string(forKey: "bf.material") ?? "") { c.pinClearance = m.pinClearance }
        let v = d.double(forKey: "bf.clearance")
        if v > 0 && v <= 1 { c.clearance = v }
        return c
    }

    private func resetAll() {
        config = ContentView.savedConfig()
        system = .metric
        sizeName = "M8"
        fine = false
        partialThread = false
        printOrientation = false
        status = ""
        colorHex = launchColorHex ?? HexColor.defaultHex
        resetToken += 1
    }

    private func applySelection() {
        guard system != .custom, let e = entries.first(where: { $0.name == sizeName }) else { return }
        config.applyStandard(e, fine: fine)
    }

    private func headStyleChanged() {
        if system == .custom {
            // Custom sizes: pick proportions from the nearest standard size for the new head style.
            config.applyHeadDefaults(Standards.nearest(diameter: config.diameter))
        } else {
            applySelection()
        }
    }

    private func systemChanged() {
        switch system {
        case .metric: sizeName = "M8"
        case .imperial: sizeName = "1/4\""
        case .custom: return
        }
        applySelection()
    }

    private func nutStyleChanged() {
        if system == .custom {
            config.applyNutDefaults(Standards.nearest(diameter: config.diameter))
        } else {
            applySelection()
        }
    }

    @MainActor
    private func regenerate() async {
        try? await Task.sleep(nanoseconds: 120_000_000)   // debounce while typing
        if Task.isCancelled { return }
        let c = config
        generating = true
        let result = await Task.detached(priority: .userInitiated) { () -> (Mesh, PreviewBuffers) in
            let m = Fastener.generate(c)
            return (m, PreviewBuffers(mesh: m))
        }.value
        if Task.isCancelled { return }
        mesh = result.0
        buffers = result.1
        warnings = Fastener.warnings(c)
        version += 1
        generating = false
    }

    // MARK: - Plate

    private var plateCount: Int { plate.reduce(0) { $0 + $1.count } }

    private var plateControls: some View {
        VStack(alignment: .leading, spacing: 14) {
            GroupBox(label: Text("Parts on the plate (\(plateCount) of \(Plate.maxParts))").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    if plate.isEmpty {
                        Text("Nothing here yet. In Part mode, set up a bolt, nut or washer and press “Add to plate”.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    ForEach($plate) { $item in
                        HStack {
                            Text(item.label)
                                .font(.callout)
                                .lineLimit(1)
                                .truncationMode(.middle)
                            Spacer()
                            Stepper(value: $item.count, in: 1...Plate.maxParts) {
                                Text("×\(item.count)").monospacedDigit()
                            }
                            Button("Edit") { editPlateItem(item) }
                            Button { plate.removeAll { $0.id == item.id } } label: {
                                Image(systemName: "trash")
                            }
                            .help("Remove from the plate")
                        }
                    }
                    HStack {
                        Button("Add current part") { addToPlate() }
                            .disabled(plateCount >= Plate.maxParts)
                        Button("Clear plate") { plate.removeAll() }
                            .disabled(plate.isEmpty)
                    }
                }
                .padding(6)
                .onChange(of: plateCount) { _ in enforcePlateLimit() }
            }

            GroupBox(label: Text("Build plate").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    NumField(label: "Width (X)", value: $plateSettings.width)
                    NumField(label: "Depth (Y)", value: $plateSettings.depth)
                    NumField(label: "Gap between parts", value: $plateSettings.gap)
                    Text("Parts are packed automatically, each in its print pose (bolts head down or flat, nuts and washers flat on the bed). Long parts are turned to run along the plate.")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(6)
            }
        }
    }

    private var platePreview: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .topTrailing) {
                plateCanvas
                if plateGenerating {
                    ProgressView().controlSize(.small).padding(12)
                }
            }
            Divider()
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(plateSummaryText).font(.caption.weight(.medium))
                    DisclosureGroup("Details", isExpanded: $showDetails) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(String(format: "%d parts · plate %g × %g mm", plateCount, plateSettings.width, plateSettings.depth))
                                .font(.caption.monospacedDigit())
                            if let d = plateDetailsText {
                                Text(d).font(.caption).foregroundColor(.secondary)
                            }
                        }
                    }
                    .font(.caption)
                    if let b = plateBuild, !b.fits {
                        Text("⚠︎ Not everything fits on the plate. Remove parts or enlarge the plate.")
                            .font(.caption)
                            .foregroundColor(.orange)
                    }
                    if !status.isEmpty {
                        Text(status).font(.caption).foregroundColor(.secondary)
                    }
                    Text("BoltForge v\(Fastener.version)").font(.caption2).foregroundColor(.secondary)
                }
                Spacer()
                HStack {
                    Button("Export 3MF…") { exportPlate(threeMF: true) }
                        .disabled(plateBuild == nil || plateGenerating)
                    Button("Export STL…") { exportPlate(threeMF: false) }
                        .keyboardShortcut("e", modifiers: .command)
                        .disabled(plateBuild == nil || plateGenerating)
                }
            }
            .padding(10)
        }
    }

    /// Top view of the plate: each part as its footprint rectangle.
    private var plateCanvas: some View {
        Canvas { ctx, size in
            let W = max(plateSettings.width, 1), D = max(plateSettings.depth, 1)
            let pad: CGFloat = 16
            let scale = max(0.01, min((size.width - 2 * pad) / CGFloat(W), (size.height - 2 * pad) / CGFloat(D)))
            let ox = (size.width - CGFloat(W) * scale) / 2
            let oy = (size.height - CGFloat(D) * scale) / 2
            let bed = CGRect(x: ox, y: oy, width: CGFloat(W) * scale, height: CGFloat(D) * scale)
            ctx.fill(Path(roundedRect: bed, cornerRadius: 4), with: .color(Color(white: 0.16)))
            // Grid every 50 mm.
            var gx = 50.0
            while gx < W {
                var p = Path(); p.move(to: CGPoint(x: ox + CGFloat(gx) * scale, y: oy)); p.addLine(to: CGPoint(x: ox + CGFloat(gx) * scale, y: oy + bed.height))
                ctx.stroke(p, with: .color(Color(white: 0.24)), lineWidth: 1)
                gx += 50
            }
            var gy = 50.0
            while gy < D {
                var p = Path(); p.move(to: CGPoint(x: ox, y: oy + CGFloat(gy) * scale)); p.addLine(to: CGPoint(x: ox + bed.width, y: oy + CGFloat(gy) * scale))
                ctx.stroke(p, with: .color(Color(white: 0.24)), lineWidth: 1)
                gy += 50
            }
            ctx.stroke(Path(roundedRect: bed, cornerRadius: 4), with: .color(Color(white: 0.5)), lineWidth: 1.5)

            guard let build = plateBuild else { return }
            let fill = Color(nsColor: HexColor.nsColor(colorHex))
            for p in build.parts {
                let r = CGRect(x: ox + CGFloat(p.x) * scale,
                               y: oy + (CGFloat(D) - CGFloat(p.y) - CGFloat(p.depth)) * scale,
                               width: CGFloat(p.width) * scale, height: CGFloat(p.depth) * scale)
                let outside = p.x + p.width > W + 1e-6 || p.y + p.depth > D + 1e-6
                ctx.fill(Path(roundedRect: r, cornerRadius: 3), with: .color(fill.opacity(0.85)))
                ctx.stroke(Path(roundedRect: r, cornerRadius: 3), with: .color(outside ? Color.red : Color.white.opacity(0.7)), lineWidth: outside ? 2 : 1)
                if r.width > 40 && r.height > 14 {
                    ctx.draw(Text(p.name).font(.system(size: 9)).foregroundColor(.black), at: CGPoint(x: r.midX, y: r.midY))
                }
            }
        }
        .background(Color(white: 0.11))
    }

    private func enforcePlateLimit() {
        var excess = plateCount - Plate.maxParts
        var i = plate.count - 1
        while excess > 0 && i >= 0 {
            let cut = min(excess, plate[i].count - 1)
            plate[i].count -= cut
            excess -= cut
            i -= 1
        }
    }

    private func addFitStrip() {
        let items = Fastener.fitTestItems(config)
        plate.removeAll { $0.label == "Fit test bolt" || $0.label.hasPrefix("Nut c=") }
        guard plateCount + items.count <= Plate.maxParts else {
            status = "The plate needs room for 8 parts. Remove some parts first."
            return
        }
        plate.append(contentsOf: items)
        mode = .plate
        status = "Added the fit test strip to the plate (\(plateCount) of \(Plate.maxParts))"
    }

    private func addToPlate() {
        guard plateCount < Plate.maxParts else {
            status = "The plate is full (\(Plate.maxParts) parts)."
            return
        }
        let c = config.sanitized()
        let label = Fastener.suggestedFileName(c)
        if let i = plate.firstIndex(where: { $0.config == c }) {
            plate[i].count += 1
        } else {
            plate.append(PlateItem(config: c, label: label))
        }
        status = "Added \(label) to the plate (\(plateCount) of \(Plate.maxParts))"
    }

    private func editPlateItem(_ item: PlateItem) {
        applyLoaded(config: item.config, system: SizeSystem.custom.rawValue, sizeName: sizeName, fine: fine,
                    partial: item.config.threadLength < item.config.length - 1e-9)
        mode = .part
    }

    @MainActor
    private func regeneratePlate() async {
        guard mode == .plate else { return }
        try? await Task.sleep(nanoseconds: 150_000_000)
        if Task.isCancelled { return }
        let items = plate
        let settings = plateSettings
        if items.isEmpty {
            plateBuild = nil
            plateGenerating = false
            return
        }
        plateGenerating = true
        let build = await Task.detached(priority: .userInitiated) { () -> PlateBuild in
            var cache: [PartConfig: [(name: String, mesh: Mesh)]] = [:]
            var parts: [(name: String, mesh: Mesh)] = []
            for item in items {
                let shells: [(name: String, mesh: Mesh)]
                if let m = cache[item.config] {
                    shells = m
                } else {
                    shells = Fastener.generateParts(item.config)
                    cache[item.config] = shells
                }
                for k in 0..<item.count {
                    let base = item.count > 1 ? "\(item.label) #\(k + 1)" : item.label
                    for s in shells {
                        parts.append((shells.count > 1 ? "\(base) \(s.name)" : base, s.mesh))
                    }
                }
            }
            return Plate.build(parts: parts, settings: settings)
        }.value
        if Task.isCancelled { return }
        plateBuild = build
        plateGenerating = false
    }

    private func exportPlate(threeMF: Bool) {
        guard let b = plateBuild, !b.parts.isEmpty else { return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [UTType(filenameExtension: threeMF ? "3mf" : "stl") ?? .data]
        panel.nameFieldStringValue = "BoltForge-plate" + (threeMF ? ".3mf" : ".stl")
        panel.canCreateDirectories = true
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            if threeMF {
                try ThreeMF.data(parts: b.parts.map { ($0.name, $0.mesh) }, colorHex: colorHex).write(to: url)
            } else {
                try b.merged.binarySTL().write(to: url)
            }
            status = "Saved \(url.lastPathComponent)" + (b.fits ? "" : " (some parts are off the plate)")
        } catch {
            status = "Export failed: \(error.localizedDescription)"
        }
    }

    private func export3MF() {
        guard let mesh else { return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [UTType(filenameExtension: "3mf") ?? .data]
        panel.nameFieldStringValue = Fastener.suggestedFileName(config) + ".3mf"
        panel.canCreateDirectories = true
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            try ThreeMF.data(parts: [(Fastener.suggestedFileName(config), mesh)], colorHex: colorHex).write(to: url)
            status = "Saved \(url.lastPathComponent)"
        } catch {
            status = "Export failed: \(error.localizedDescription)"
        }
    }

    // MARK: - Presets

    private func savePreset() {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.json]
        let name = Fastener.suggestedFileName(config)
        panel.nameFieldStringValue = name + ".boltforge.json"
        panel.canCreateDirectories = true
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let preset = PresetFile(name: name, config: config, system: system.rawValue, sizeName: sizeName,
                                fine: fine, partialThread: partialThread, colorHex: colorHex,
                                plate: plate, plateSettings: plateSettings)
        do {
            try preset.jsonData().write(to: url)
            status = "Saved preset \(url.lastPathComponent)"
        } catch {
            status = "Could not save the preset: \(error.localizedDescription)"
        }
    }

    private func loadPreset() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            let p = try PresetFile.load(Data(contentsOf: url))
            plate = p.plate
            plateSettings = p.plateSettings
            if let hex = HexColor.normalize(p.colorHex) { colorHex = hex }
            applyLoaded(config: p.config, system: p.system, sizeName: p.sizeName, fine: p.fine, partial: p.partialThread)
            status = "Loaded preset \(url.lastPathComponent)"
        } catch {
            status = "Could not load the preset: \(error.localizedDescription)"
        }
    }

    /// Puts loaded values into the editor. The style and size handlers are held off for a moment so they
    /// do not overwrite what was just loaded.
    private func applyLoaded(config c: PartConfig, system sys: String, sizeName name: String, fine f: Bool, partial: Bool) {
        loadingPreset = true
        system = SizeSystem(rawValue: sys) ?? .custom
        sizeName = name
        fine = f
        partialThread = partial
        config = c
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 150_000_000)
            config = c
            try? await Task.sleep(nanoseconds: 400_000_000)
            loadingPreset = false
        }
    }

    private func exportSTL() {
        guard let mesh else { return }
        let panel = NSSavePanel()
        panel.allowedContentTypes = [UTType(filenameExtension: "stl") ?? .data]
        panel.nameFieldStringValue = Fastener.suggestedFileName(config) + ".stl"
        panel.canCreateDirectories = true
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let open = mesh.edgeImbalance()
        do {
            try mesh.binarySTL().write(to: url)
            status = open == 0
                ? "Saved \(url.lastPathComponent) (closed mesh, ready to slice)"
                : "Saved \(url.lastPathComponent), but \(open) open edges were found. Check it in your slicer."
        } catch {
            status = "Export failed: \(error.localizedDescription)"
        }
    }
}
