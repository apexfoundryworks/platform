import Foundation

/// A saved BoltForge setup: the part being edited, the size selection, the display color and the plate.
public struct PresetFile: Sendable {
    public var name: String
    public var config: PartConfig
    public var system: String
    public var sizeName: String
    public var fine: Bool
    public var partialThread: Bool
    public var colorHex: String
    public var plate: [PlateItem]
    public var plateSettings: PlateSettings

    public init(name: String, config: PartConfig, system: String, sizeName: String, fine: Bool,
                partialThread: Bool, colorHex: String, plate: [PlateItem], plateSettings: PlateSettings) {
        self.name = name; self.config = config; self.system = system; self.sizeName = sizeName
        self.fine = fine; self.partialThread = partialThread; self.colorHex = colorHex
        self.plate = plate; self.plateSettings = plateSettings
    }

    public enum PresetError: LocalizedError {
        case notAPreset
        case badValue(String)
        public var errorDescription: String? {
            switch self {
            case .notAPreset: return "This file is not a BoltForge preset."
            case .badValue(let s): return "The preset has a value this version does not understand (\(s))."
            }
        }
    }

    // MARK: Writing

    public func jsonData() throws -> Data {
        let plateObj = try plate.map { item -> [String: Any] in
            ["label": item.label, "count": item.count, "config": try Self.object(item.config)]
        }
        let root: [String: Any] = [
            "format": "BoltForgePreset",
            "version": 1,
            "name": name,
            "config": try Self.object(config),
            "system": system,
            "sizeName": sizeName,
            "fine": fine,
            "partialThread": partialThread,
            "colorHex": colorHex,
            "plate": plateObj,
            "plateSettings": try Self.object(plateSettings),
        ]
        return try JSONSerialization.data(withJSONObject: root, options: [.prettyPrinted, .sortedKeys])
    }

    // MARK: Reading

    /// Tolerant reader: any value missing from the file keeps its default, so presets from older versions still load.
    public static func load(_ data: Data) throws -> PresetFile {
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              (root["format"] as? String) == "BoltForgePreset" else { throw PresetError.notAPreset }
        let config = try merged(PartConfig(), with: root["config"] as? [String: Any] ?? [:])
        var plate: [PlateItem] = []
        for case let item as [String: Any] in (root["plate"] as? [Any] ?? []) {
            let cfg = try merged(PartConfig(), with: item["config"] as? [String: Any] ?? [:])
            let count = Swift.min(Swift.max(item["count"] as? Int ?? 1, 1), Plate.maxParts)
            plate.append(PlateItem(config: cfg, count: count,
                                   label: item["label"] as? String ?? Fastener.suggestedFileName(cfg)))
        }
        let settings = try merged(PlateSettings(), with: root["plateSettings"] as? [String: Any] ?? [:])
        return PresetFile(name: root["name"] as? String ?? "Preset",
                          config: config,
                          system: root["system"] as? String ?? "Metric",
                          sizeName: root["sizeName"] as? String ?? "M8",
                          fine: root["fine"] as? Bool ?? false,
                          partialThread: root["partialThread"] as? Bool ?? false,
                          colorHex: root["colorHex"] as? String ?? "",
                          plate: plate,
                          plateSettings: settings)
    }

    // MARK: Helpers

    private static func object<T: Encodable>(_ value: T) throws -> [String: Any] {
        let data = try JSONEncoder().encode(value)
        return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }

    /// Defaults first, then every key found in the file that the current version knows about.
    private static func merged<T: Codable>(_ base: T, with overrides: [String: Any]) throws -> T {
        var dict = try object(base)
        for (k, v) in overrides where dict[k] != nil { dict[k] = v }
        let data = try JSONSerialization.data(withJSONObject: dict)
        do { return try JSONDecoder().decode(T.self, from: data) }
        catch { throw PresetError.badValue(String(describing: error)) }
    }
}
