// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BoltForge",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "BoltForge", targets: ["BoltForge"])
    ],
    targets: [
        // Pure-Swift geometry from the original native app (kept with its tests; the app no longer uses it).
        .target(name: "FastenerKit"),
        // macOS app: a native window that runs the BoltForge web app (index.html).
        .executableTarget(name: "BoltForge"),
        .testTarget(name: "FastenerKitTests", dependencies: ["FastenerKit"]),
    ]
)
