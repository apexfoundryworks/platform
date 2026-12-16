// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BoltForge",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "BoltForge", targets: ["BoltForge"])
    ],
    targets: [
        // Pure-Swift geometry (no UI dependencies).
        .target(name: "FastenerKit"),
        // SwiftUI + SceneKit macOS app.
        .executableTarget(name: "BoltForge", dependencies: ["FastenerKit"]),
        .testTarget(name: "FastenerKitTests", dependencies: ["FastenerKit"]),
    ]
)
