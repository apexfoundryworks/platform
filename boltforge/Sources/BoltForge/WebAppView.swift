import SwiftUI
import AppKit
import WebKit
import UniformTypeIdentifiers

/// Where the web app is hosted, used for "Copy link" so shared links open in any browser.
let publicURL = "https://apexfoundryworks.com/boltforge/"

/// Finds the bundled web app: inside BoltForge.app, or next to Package.swift when run with `swift run`.
func webAppFile() -> URL? {
    if let url = Bundle.main.url(forResource: "BoltForge", withExtension: "html") { return url }
    let source = URL(fileURLWithPath: #filePath)            // .../boltforge/Sources/BoltForge/WebAppView.swift
    let dev = source.deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("index.html")
    return FileManager.default.fileExists(atPath: dev.path) ? dev : nil
}

/// Serves the web app from boltforge://app/ so it has a stable origin (favorites and settings persist).
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let file = webAppFile(), let data = try? Data(contentsOf: file), let url = task.request.url else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"])!
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

struct WebAppView: NSViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: "boltforge")
        config.websiteDataStore = .default()
        // "Copy link": put the public web address on the Mac clipboard instead of the app-internal one.
        config.userContentController.add(context.coordinator, name: "copy")
        let js = """
        (function(){
          const pub = \(String(reflecting: publicURL));
          const copy = t => { window.webkit.messageHandlers.copy.postMessage(String(t).replace(/^boltforge:\\/\\/app\\/[^#]*/, pub)); return Promise.resolve(); };
          try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: copy }, configurable: true }); } catch (e) {}
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.setValue(false, forKey: "drawsBackground")
        if webAppFile() != nil {
            web.load(URLRequest(url: URL(string: "boltforge://app/index.html")!))
        } else {
            web.loadHTMLString("<p style='font:15px -apple-system;padding:2em'>BoltForge could not find its web app (BoltForge.html). Rebuild with build_app.sh.</p>", baseURL: nil)
        }
        return web
    }

    func updateNSView(_ nsView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
        // MARK: Clipboard
        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "copy", let text = message.body as? String else { return }
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        }

        // MARK: Navigation: exports become downloads, outside links open in the browser
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.shouldPerformDownload { decisionHandler(.download); return }
            if let url = action.request.url, let scheme = url.scheme,
               !["boltforge", "blob", "data", "about"].contains(scheme) {
                NSWorkspace.shared.open(url); decisionHandler(.cancel); return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            decisionHandler(response.canShowMIMEType ? .allow : .download)
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, url.scheme == "http" || url.scheme == "https" { NSWorkspace.shared.open(url) }
            return nil
        }

        // MARK: Save panel for STL, 3MF, presets and favorites
        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                      suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = suggestedFilename
            panel.canCreateDirectories = true
            panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
            let ext = (suggestedFilename as NSString).pathExtension
            if !ext.isEmpty, let type = UTType(filenameExtension: ext) { panel.allowedContentTypes = [type] }
            panel.begin { result in
                guard result == .OK, let url = panel.url else { completionHandler(nil); return }
                try? FileManager.default.removeItem(at: url)   // the user already confirmed replacing it
                completionHandler(url)
            }
        }

        // MARK: Open panel for "Load preset" and "Import favorites"
        func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
            let panel = NSOpenPanel()
            panel.allowsMultipleSelection = parameters.allowsMultipleSelection
            panel.canChooseDirectories = false
            panel.allowedContentTypes = [.json]
            panel.begin { completionHandler($0 == .OK ? panel.urls : nil) }
        }

        // MARK: alert() and confirm()
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = NSAlert(); a.messageText = "BoltForge"; a.informativeText = message
            a.runModal(); completionHandler()
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = NSAlert(); a.messageText = "BoltForge"; a.informativeText = message
            a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
            completionHandler(a.runModal() == .alertFirstButtonReturn)
        }
    }
}
