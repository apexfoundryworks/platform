import SwiftUI
import SceneKit
import AppKit

/// Orbitable 3D preview. Z-up part coordinates are rotated into SceneKit's Y-up space.
struct SceneContainer: NSViewRepresentable {
    var buffers: PreviewBuffers?
    var version: Int
    /// false: head/top faces up (shows the drive). true: exactly as it will print (Z = 0 on the bed).
    var printOrientation: Bool
    var resetToken: Int
    var colorHex: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> SCNView {
        let view = SCNView()
        view.scene = SCNScene()
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = true
        view.antialiasingMode = .multisampling4X
        view.backgroundColor = NSColor(calibratedWhite: 0.13, alpha: 1)
        view.defaultCameraController.interactionMode = .orbitTurntable
        view.defaultCameraController.inertiaEnabled = true
        return view
    }

    func updateNSView(_ view: SCNView, context: Context) {
        context.coordinator.apply(to: view, buffers: buffers, version: version,
                                  printOrientation: printOrientation, resetToken: resetToken, colorHex: colorHex)
    }

    final class Coordinator {
        private var node: SCNNode?
        private var lastVersion = -1
        private var lastReset = 0
        private var lastRadius: Float = 0
        private var lastPrint: Bool?
        private var lastColor = ""

        func apply(to view: SCNView, buffers: PreviewBuffers?, version: Int, printOrientation: Bool, resetToken: Int, colorHex: String) {
            guard let scene = view.scene else { return }
            var needsFrame = false

            if version != lastVersion {
                lastVersion = version
                node?.removeFromParentNode()
                node = nil
                if let b = buffers {
                    let n = SCNNode(geometry: b.makeGeometry(color: HexColor.nsColor(colorHex)))
                    lastColor = colorHex
                    n.pivot = SCNMatrix4MakeTranslation(CGFloat(b.center.x), CGFloat(b.center.y), CGFloat(b.center.z))
                    scene.rootNode.addChildNode(n)
                    node = n
                    lastPrint = nil
                    // Re-frame only when the part size changes a lot, so tweaking a value keeps your view.
                    if lastRadius == 0 || abs(b.radius - lastRadius) / lastRadius > 0.3 { needsFrame = true }
                    lastRadius = b.radius
                }
            }

            if let n = node, lastPrint != printOrientation {
                let angle = printOrientation ? -CGFloat.pi / 2 : CGFloat.pi / 2
                n.eulerAngles = SCNVector3(x: angle, y: 0, z: 0)
                lastPrint = printOrientation
            }

            if colorHex != lastColor {
                lastColor = colorHex
                node?.geometry?.firstMaterial?.diffuse.contents = HexColor.nsColor(colorHex)
            }

            if resetToken != lastReset {
                lastReset = resetToken
                needsFrame = true
            }

            if needsFrame, let n = node {
                DispatchQueue.main.async {
                    view.defaultCameraController.frameNodes([n])
                }
            }
        }
    }
}
