import Foundation

/// Minimal ZIP writer (stored, no compression): enough for a 3MF package.
enum Zip {
    private static let table: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 { c = (c & 1) != 0 ? (0xEDB88320 ^ (c >> 1)) : (c >> 1) }
        return c
    }

    static func crc32(_ data: Data) -> UInt32 {
        var c: UInt32 = 0xFFFF_FFFF
        data.withUnsafeBytes { (raw: UnsafeRawBufferPointer) in
            for b in raw { c = table[Int((c ^ UInt32(b)) & 0xFF)] ^ (c >> 8) }
        }
        return c ^ 0xFFFF_FFFF
    }

    private static func le16(_ v: UInt16) -> [UInt8] { [UInt8(v & 0xFF), UInt8(v >> 8)] }
    private static func le32(_ v: UInt32) -> [UInt8] {
        [UInt8(v & 0xFF), UInt8((v >> 8) & 0xFF), UInt8((v >> 16) & 0xFF), UInt8((v >> 24) & 0xFF)]
    }

    static func store(_ files: [(name: String, data: Data)]) -> Data {
        var out = Data()
        var central = Data()
        for f in files {
            let name = Array(f.name.utf8)
            let crc = crc32(f.data)
            let size = UInt32(f.data.count)
            let offset = UInt32(out.count)
            // Local file header (DOS date 1980-01-01, time 0).
            out.append(contentsOf: le32(0x0403_4B50) + le16(20) + le16(0) + le16(0) + le16(0) + le16(0x21)
                       + le32(crc) + le32(size) + le32(size) + le16(UInt16(name.count)) + le16(0))
            out.append(contentsOf: name)
            out.append(f.data)
            // Central directory entry.
            central.append(contentsOf: le32(0x0201_4B50) + le16(20) + le16(20) + le16(0) + le16(0) + le16(0) + le16(0x21)
                           + le32(crc) + le32(size) + le32(size) + le16(UInt16(name.count)) + le16(0) + le16(0)
                           + le16(0) + le16(0) + le32(0) + le32(offset))
            central.append(contentsOf: name)
        }
        let cdOffset = UInt32(out.count)
        out.append(central)
        out.append(contentsOf: le32(0x0605_4B50) + le16(0) + le16(0) + le16(UInt16(files.count)) + le16(UInt16(files.count))
                   + le32(UInt32(central.count)) + le32(cdOffset) + le16(0))
        return out
    }
}

/// 3MF export: one object per part, in millimetres, with an optional display color.
public enum ThreeMF {
    public static func data(parts: [(name: String, mesh: Mesh)], colorHex: String?) -> Data {
        var xml = String()
        xml += "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
        xml += "<model unit=\"millimeter\" xml:lang=\"en-US\" xmlns=\"http://schemas.microsoft.com/3dmanufacturing/core/2015/02\">\n"
        xml += " <metadata name=\"Application\">BoltForge</metadata>\n"
        xml += " <resources>\n"
        var pid = ""
        var hex = colorHex ?? ""
        if hex.hasPrefix("#") { hex.removeFirst() }
        if hex.count == 6, hex.allSatisfy({ $0.isHexDigit }) {
            xml += "  <basematerials id=\"1\"><base name=\"Part\" displaycolor=\"#\(hex.uppercased())\"/></basematerials>\n"
            pid = " pid=\"1\" pindex=\"0\""
        }
        for (i, p) in parts.enumerated() {
            xml += "  <object id=\"\(i + 2)\" name=\"\(escape(p.name))\" type=\"model\"\(pid)>\n"
            xml += "   <mesh>\n    <vertices>\n"
            for v in p.mesh.vertices {
                xml += "     <vertex x=\"\(num(v.x))\" y=\"\(num(v.y))\" z=\"\(num(v.z))\"/>\n"
            }
            xml += "    </vertices>\n    <triangles>\n"
            let idx = p.mesh.indices
            var t = 0
            while t + 2 < idx.count {
                xml += "     <triangle v1=\"\(idx[t])\" v2=\"\(idx[t + 1])\" v3=\"\(idx[t + 2])\"/>\n"
                t += 3
            }
            xml += "    </triangles>\n   </mesh>\n  </object>\n"
        }
        xml += " </resources>\n <build>\n"
        for i in 0..<parts.count { xml += "  <item objectid=\"\(i + 2)\"/>\n" }
        xml += " </build>\n</model>\n"

        let types = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"model\" ContentType=\"application/vnd.ms-package.3dmanufacturing-3dmodel+xml\"/></Types>"
        let rels = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Target=\"/3D/3dmodel.model\" Id=\"rel0\" Type=\"http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel\"/></Relationships>"
        return Zip.store([
            ("[Content_Types].xml", Data(types.utf8)),
            ("_rels/.rels", Data(rels.utf8)),
            ("3D/3dmodel.model", Data(xml.utf8)),
        ])
    }

    private static func num(_ v: Double) -> String {
        var s = String(format: "%.4f", v)
        if s == "-0.0000" { s = "0.0000" }
        return s
    }

    private static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }
}
