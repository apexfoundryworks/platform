import SwiftUI
import AppKit

// The Mac app shows the BoltForge web app (index.html, bundled into the .app by build_app.sh)
// in a native window, so the Mac and web versions always have the same features.

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        // Needed when launched from `swift run` / Xcode as a bare executable (no .app bundle).
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main
struct BoltForgeApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup("BoltForge") {
            WebAppView()
                .frame(minWidth: 900, minHeight: 640)
        }
        .defaultSize(width: 1280, height: 840)
    }
}
