import Foundation
import AppKit
import SceneKit
import simd
import FastenerKit

/// Flat triangle soup with crease-aware smooth normals, ready for SceneKit.
/// Built off the main thread; turned into an SCNGeometry on the main thread.
struct PreviewBuffers: Sendable {
    var positions: [SIMD3<Float>] = []
    var normals: [SIMD3<Float>] = []
    var center = SIMD3<Float>(repeating: 0)
    var radius: Float = 1

    init(mesh: Mesh, creaseDegrees: Float = 38) {
        let tc = mesh.triangleCount
        guard tc > 0 else { return }
        let verts = mesh.vertices.map { SIMD3<Float>(Float($0.x), Float($0.y), Float($0.z)) }
        let idx = mesh.indices

        var areaN = [SIMD3<Float>](repeating: .zero, count: tc)
        var unitN = [SIMD3<Float>](repeating: .zero, count: tc)
        for t in 0..<tc {
            let a = verts[Int(idx[3 * t])], b = verts[Int(idx[3 * t + 1])], c = verts[Int(idx[3 * t + 2])]
            let n = simd_cross(b - a, c - a)
            areaN[t] = n
            let l = simd_length(n)
            unitN[t] = l > 0 ? n / l : .zero
        }

        // Vertex -> adjacent triangles (CSR layout).
        var start = [Int32](repeating: 0, count: verts.count + 1)
        for i in idx { start[Int(i) + 1] += 1 }
        for i in 0..<verts.count { start[i + 1] += start[i] }
        var fill = start
        var adj = [Int32](repeating: 0, count: idx.count)
        for t in 0..<tc {
            for c in 0..<3 {
                let v = Int(idx[3 * t + c])
                adj[Int(fill[v])] = Int32(t)
                fill[v] += 1
            }
        }

        let cosCrease = cos(creaseDegrees * Float.pi / 180)
        positions.reserveCapacity(tc * 3)
        normals.reserveCapacity(tc * 3)
        for t in 0..<tc {
            for c in 0..<3 {
                let v = Int(idx[3 * t + c])
                var sum = SIMD3<Float>.zero
                for k in Int(start[v])..<Int(start[v + 1]) {
                    let f = Int(adj[k])
                    if simd_dot(unitN[f], unitN[t]) >= cosCrease { sum += areaN[f] }
                }
                let l = simd_length(sum)
                normals.append(l > 0 ? sum / l : unitN[t])
                positions.append(verts[v])
            }
        }

        if let b = mesh.bounds {
            let lo = SIMD3<Float>(Float(b.min.x), Float(b.min.y), Float(b.min.z))
            let hi = SIMD3<Float>(Float(b.max.x), Float(b.max.y), Float(b.max.z))
            center = (lo + hi) / 2
            radius = max(simd_length(hi - lo) / 2, 0.001)
        }
    }

    func makeGeometry(color: NSColor) -> SCNGeometry {
        func source(_ a: [SIMD3<Float>], _ semantic: SCNGeometrySource.Semantic) -> SCNGeometrySource {
            let data = a.withUnsafeBytes { Data($0) }
            return SCNGeometrySource(
                data: data, semantic: semantic, vectorCount: a.count,
                usesFloatComponents: true, componentsPerVector: 3,
                bytesPerComponent: MemoryLayout<Float>.size,
                dataOffset: 0, dataStride: MemoryLayout<SIMD3<Float>>.stride)
        }
        let indices = [UInt32](0..<UInt32(positions.count))
        let element = SCNGeometryElement(indices: indices, primitiveType: .triangles)
        let geometry = SCNGeometry(sources: [source(positions, .vertex), source(normals, .normal)], elements: [element])
        let material = SCNMaterial()
        material.lightingModel = .blinn
        material.diffuse.contents = color
        material.specular.contents = NSColor(calibratedWhite: 0.9, alpha: 1)
        material.shininess = 0.35
        geometry.materials = [material]
        return geometry
    }
}
