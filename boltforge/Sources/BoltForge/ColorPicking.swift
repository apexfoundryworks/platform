import SwiftUI
import AppKit

/// Hex string <-> color helpers. Colors are sRGB and stored as "#RRGGBB".
enum HexColor {
    static let defaultHex = "#C7CCD6"

    /// Accepts "#RRGGBB" or "RRGGBB" (and "#RGB" when `allowShort`). Returns "#RRGGBB" or nil.
    static func normalize(_ text: String, allowShort: Bool = false) -> String? {
        var t = text.trimmingCharacters(in: .whitespaces)
        if t.hasPrefix("#") { t.removeFirst() }
        if allowShort && t.count == 3 { t = t.map { "\($0)\($0)" }.joined() }
        guard t.count == 6, t.allSatisfy({ $0.isHexDigit }) else { return nil }
        return "#" + t.uppercased()
    }

    static func nsColor(_ hex: String) -> NSColor {
        guard let n = normalize(hex), let v = UInt32(n.dropFirst(), radix: 16) else {
            return NSColor(calibratedWhite: 0.78, alpha: 1)
        }
        return NSColor(srgbRed: CGFloat((v >> 16) & 0xFF) / 255,
                       green: CGFloat((v >> 8) & 0xFF) / 255,
                       blue: CGFloat(v & 0xFF) / 255,
                       alpha: 1)
    }

    static func hex(from color: NSColor) -> String {
        let c = color.usingColorSpace(.sRGB) ?? color
        return String(format: "#%02X%02X%02X",
                      Int((c.redComponent * 255).rounded()),
                      Int((c.greenComponent * 255).rounded()),
                      Int((c.blueComponent * 255).rounded()))
    }

    static func hsb(_ hex: String) -> (h: Double, s: Double, b: Double) {
        let c = nsColor(hex).usingColorSpace(.sRGB) ?? nsColor(hex)
        var h: CGFloat = 0, s: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        c.getHue(&h, saturation: &s, brightness: &b, alpha: &a)
        return (Double(h), Double(s), Double(b))
    }

    static func hex(h: Double, s: Double, b: Double) -> String {
        hex(from: NSColor(hue: CGFloat(h), saturation: CGFloat(s), brightness: CGFloat(b), alpha: 1))
    }
}

/// Swatch button + hex text box. Click the swatch for the gradient palette; type a hex value to set it directly.
struct ColorField: View {
    @Binding var hex: String
    @State private var draft = ""
    @State private var showPalette = false

    var body: some View {
        HStack(spacing: 10) {
            Button { showPalette.toggle() } label: {
                RoundedRectangle(cornerRadius: 6)
                    .fill(Color(nsColor: HexColor.nsColor(hex)))
                    .frame(width: 44, height: 26)
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.secondary.opacity(0.7), lineWidth: 1))
            }
            .buttonStyle(.plain)
            .help("Click to open the color palette")
            .popover(isPresented: $showPalette, arrowEdge: .bottom) {
                GradientColorPicker(hex: $hex)
                    .padding(14)
            }

            TextField("#RRGGBB", text: $draft)
                .textFieldStyle(.roundedBorder)
                .font(.system(.body, design: .monospaced))
                .frame(width: 104)
                .onSubmit {
                    if let n = HexColor.normalize(draft, allowShort: true) { hex = n; draft = n }
                    else { draft = hex }   // invalid: put the current value back
                }
            Spacer()
        }
        .onAppear { draft = hex }
        .onChange(of: draft) { d in
            // Update live as soon as a complete 6-digit value is typed.
            if let n = HexColor.normalize(d), n != hex { hex = n }
        }
        .onChange(of: hex) { h in
            if HexColor.normalize(draft) != h { draft = h }
        }
    }
}

/// Saturation/brightness square on top of a rainbow hue slider, both drawn with linear gradients.
struct GradientColorPicker: View {
    @Binding var hex: String
    @State private var h = 0.0
    @State private var s = 0.0
    @State private var b = 1.0
    @State private var lastPushed = ""

    private let presets = ["#C7CCD6", "#FFFFFF", "#1C1C1E", "#E53935", "#FB8C00", "#FDD835",
                           "#43A047", "#00ACC1", "#1E88E5", "#8E24AA", "#EC407A", "#795548"]
    private let squareW: CGFloat = 250
    private let squareH: CGFloat = 170
    private let thumb: CGFloat = 18

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Saturation (left to right) and brightness (top to bottom)
            ZStack {
                Color(hue: h, saturation: 1, brightness: 1)
                LinearGradient(colors: [.white, Color.white.opacity(0)], startPoint: .leading, endPoint: .trailing)
                LinearGradient(colors: [Color.black.opacity(0), .black], startPoint: .top, endPoint: .bottom)
                Circle()
                    .stroke(Color.white, lineWidth: 2)
                    .overlay(Circle().stroke(Color.black.opacity(0.45), lineWidth: 1).padding(-1))
                    .frame(width: 16, height: 16)
                    .position(x: s * squareW, y: (1 - b) * squareH)
            }
            .frame(width: squareW, height: squareH)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0).onChanged { v in
                    s = min(max(v.location.x / squareW, 0), 1)
                    b = 1 - min(max(v.location.y / squareH, 0), 1)
                    push()
                }
            )

            // Hue
            ZStack(alignment: .leading) {
                LinearGradient(
                    colors: stride(from: 0.0, through: 1.0, by: 1.0 / 6.0).map { Color(hue: $0, saturation: 1, brightness: 1) },
                    startPoint: .leading, endPoint: .trailing)
                    .frame(height: 12)
                    .clipShape(Capsule())
                Circle()
                    .fill(Color(hue: h, saturation: 1, brightness: 1))
                    .overlay(Circle().stroke(Color.white, lineWidth: 2))
                    .shadow(radius: 1)
                    .frame(width: thumb, height: thumb)
                    .offset(x: h * (squareW - thumb))
            }
            .frame(width: squareW, height: thumb)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0).onChanged { v in
                    h = min(max((v.location.x - thumb / 2) / (squareW - thumb), 0), 1)
                    push()
                }
            )

            // Quick swatches
            LazyVGrid(columns: Array(repeating: GridItem(.fixed(30), spacing: 6), count: 6), spacing: 6) {
                ForEach(presets, id: \.self) { p in
                    Button { hex = p } label: {
                        RoundedRectangle(cornerRadius: 5)
                            .fill(Color(nsColor: HexColor.nsColor(p)))
                            .frame(width: 30, height: 22)
                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(Color.secondary.opacity(0.6), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .onAppear { load() }
        .onChange(of: hex) { new in
            if new != lastPushed { load() }   // changed from outside (typed hex or swatch), not by dragging here
        }
    }

    private func push() {
        let n = HexColor.hex(h: h, s: s, b: b)
        lastPushed = n
        hex = n
    }

    private func load() {
        let v = HexColor.hsb(hex)
        // Keep the current hue when the color is gray/white/black so the hue slider does not jump to red.
        if v.s > 0.001 && v.b > 0.001 { h = v.h }
        s = v.s
        b = v.b
    }
}
