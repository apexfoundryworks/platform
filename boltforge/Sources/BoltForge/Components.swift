import SwiftUI
import AppKit

/// Labelled numeric text field.
struct NumField: View {
    let label: String
    @Binding var value: Double
    var unit: String = "mm"

    var body: some View {
        HStack {
            Text(label)
            Spacer()
            TextField("", value: $value, format: FloatingPointFormatStyle<Double>().precision(.fractionLength(0...3)))
                .textFieldStyle(.roundedBorder)
                .multilineTextAlignment(.trailing)
                .frame(width: 84)
            Text(unit)
                .foregroundColor(.secondary)
                .frame(width: 26, alignment: .leading)
        }
    }
}

/// One picture tile in a style gallery (head styles, nut styles).
struct StyleCard: View {
    let title: String
    let image: NSImage?
    let selected: Bool
    let enabled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 4) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8)
                        .fill(Color(white: 0.17))
                    if let image {
                        Image(nsImage: image)
                            .resizable()
                            .scaledToFit()
                            .padding(2)
                    } else {
                        Image(systemName: "gearshape")
                            .font(.title2)
                            .foregroundColor(.gray)
                    }
                    if !enabled {
                        VStack {
                            Spacer()
                            Text("Phase 2")
                                .font(.system(size: 9, weight: .semibold))
                                .padding(.horizontal, 5)
                                .padding(.vertical, 1)
                                .background(Capsule().fill(Color.black.opacity(0.6)))
                                .foregroundColor(.white)
                                .padding(.bottom, 4)
                        }
                    }
                }
                .frame(height: 78)
                Text(title)
                    .font(.caption)
                    .lineLimit(1)
                    .foregroundColor(.primary)
            }
            .padding(4)
            .overlay(
                RoundedRectangle(cornerRadius: 10)
                    .stroke(selected ? Color.accentColor : Color.clear, lineWidth: 2)
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
    }
}
