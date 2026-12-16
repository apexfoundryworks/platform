import SwiftUI
import SceneKit
import Metal
import FastenerKit

/// Renders the picture on each style card from the real generated geometry, so pictures always match the part.
/// The scenes are kept so a color change only swaps the material and re-snapshots.
final class ThumbnailStore: ObservableObject {
    @Published private(set) var images: [String: NSImage] = [:]

    private struct Entry {
        let renderer: SCNRenderer
        let node: SCNNode
    }
    private var entries: [String: Entry] = [:]
    private let side: CGFloat = 150

    static func key(head: HeadStyle) -> String { "head:" + head.rawValue }
    static func key(nut: NutStyle) -> String { "nut:" + nut.rawValue }

    func prepare(color: NSColor) {
        guard entries.isEmpty, let device = MTLCreateSystemDefaultDevice() else { return }
        let m8 = Standards.metric.first { $0.name == "M8" }!

        for head in HeadStyle.allCases where head.isImplemented {
            var c = PartConfig()
            c.kind = .bolt
            c.head = head
            c.applyStandard(m8, fine: false)
            c.length = 12
            c.threadLength = 12
            add(Self.key(head: head), mesh: Fastener.generate(c), device: device, color: color)
        }
        for nut in NutStyle.allCases where nut.isImplemented {
            var c = PartConfig()
            c.kind = .nut
            c.nut = nut
            c.applyStandard(m8, fine: false)
            add(Self.key(nut: nut), mesh: Fastener.generate(c), device: device, color: color)
        }
        snapshotAll()
    }

    /// Recolor every card.
    func setColor(_ color: NSColor) {
        for e in entries.values { e.node.geometry?.firstMaterial?.diffuse.contents = color }
        snapshotAll()
    }

    private func snapshotAll() {
        var result: [String: NSImage] = [:]
        for (k, e) in entries {
            result[k] = e.renderer.snapshot(atTime: 0,
                                            with: CGSize(width: side * 2, height: side * 2),
                                            antialiasingMode: .multisampling4X)
        }
        images = result
    }

    private func add(_ key: String, mesh: Mesh, device: MTLDevice, color: NSColor) {
        let buffers = PreviewBuffers(mesh: mesh)
        guard !buffers.positions.isEmpty else { return }

        let scene = SCNScene()
        scene.background.contents = NSColor(calibratedWhite: 0.17, alpha: 1)

        let node = SCNNode(geometry: buffers.makeGeometry(color: color))
        node.pivot = SCNMatrix4MakeTranslation(CGFloat(buffers.center.x), CGFloat(buffers.center.y), CGFloat(buffers.center.z))
        node.eulerAngles = SCNVector3(x: CGFloat.pi / 2, y: 0, z: 0)   // drive / top face toward the camera
        scene.rootNode.addChildNode(node)

        let camera = SCNCamera()
        camera.fieldOfView = 30
        let camNode = SCNNode()
        camNode.camera = camera
        let dist = CGFloat(buffers.radius) / CGFloat(sin(15.0 * Double.pi / 180)) * 1.1
        camNode.position = SCNVector3(x: 0, y: dist * 0.55, z: dist * 0.85)
        scene.rootNode.addChildNode(camNode)
        let look = SCNLookAtConstraint(target: node)
        look.isGimbalLockEnabled = true
        camNode.constraints = [look]

        let sun = SCNNode()
        sun.light = SCNLight()
        sun.light?.type = .directional
        sun.light?.intensity = 900
        sun.eulerAngles = SCNVector3(x: -CGFloat.pi / 3, y: CGFloat.pi / 5, z: 0)
        scene.rootNode.addChildNode(sun)
        let fill = SCNNode()
        fill.light = SCNLight()
        fill.light?.type = .ambient
        fill.light?.intensity = 450
        scene.rootNode.addChildNode(fill)

        let renderer = SCNRenderer(device: device, options: nil)
        renderer.scene = scene
        renderer.pointOfView = camNode
        entries[key] = Entry(renderer: renderer, node: node)
    }
}
