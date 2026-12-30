import AppKit
import WebKit
import AVFoundation
import UniformTypeIdentifiers

// The only document in this window is the packaged local rehearsal page.
@main
@MainActor
final class Launcher: NSObject, NSApplicationDelegate, NSMenuDelegate, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow?
    private var document: URL?
    private weak var rehearsal: WKWebView?
    private var camera: PreviewCamera?
    private var selection = UUID()
    private var pulse: Timer?
    private var lastImage: TimeInterval = 0
    private var sending = false
    private enum SourceState: String { case sample, waiting, lost }
    private var sourceState: SourceState = .sample
    private let title = "180 Live — Rehearsal Only"

    static func main() {
        let app = NSApplication.shared
        let delegate = Launcher()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let file = Bundle.main.url(forResource: "180-Live", withExtension: "html") else {
            let warning = NSAlert()
            warning.messageText = "The rehearsal page is missing."
            warning.informativeText = "Rebuild the launcher from the full project folder."
            warning.runModal()
            NSApp.terminate(nil)
            return
        }
        document = file.standardizedFileURL
        let config = WKWebViewConfiguration()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        rehearsal = web
        web.uiDelegate = self
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = false

        let area = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1200, height: 820)
        let frame = NSRect(x: 0, y: 0, width: min(area.width * 0.95, 1550), height: min(area.height * 0.90, 1020))
        let main = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                            backing: .buffered, defer: false)
        main.title = title
        main.minSize = NSSize(width: 680, height: 500)
        main.isReleasedWhenClosed = false
        main.appearance = NSAppearance(named: .darkAqua)
        main.contentView = web
        main.center()
        window = main
        installMenus()
        main.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.loadFileURL(file, allowingReadAccessTo: file)
    }

    private func installMenus() {
        let bar = NSMenu()
        func addMenu(_ name: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let menu = NSMenu(title: name)
            item.submenu = menu
            return menu
        }
        let app = addMenu("180 Live")
        app.addItem(withTitle: "Quit 180 Live", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = addMenu("Edit")
        for (name, command, key) in [("Undo", "undo:", "z"), ("Cut", "cut:", "x"),
                                     ("Copy", "copy:", "c"), ("Paste", "paste:", "v"),
                                     ("Select All", "selectAll:", "a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(command), keyEquivalent: key)
        }
        addMenu("Camera").delegate = self
        let view = addMenu("Window")
        view.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        view.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    // Opening the menu lists sources. Only a deliberate choice requests camera access.
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let stop = menu.addItem(withTitle: "Stop Camera • Use Sample", action: #selector(stopCamera),
                                keyEquivalent: "")
        stop.target = self
        stop.state = sourceState == .sample ? .on : .off
        menu.addItem(.separator())
        var types: [AVCaptureDevice.DeviceType] = [.builtInWideAngleCamera]
        if #available(macOS 14.0, *) {
            types += [.external, .continuityCamera]
        } else {
            types += [.externalUnknown]
        }
        let devices = AVCaptureDevice.DiscoverySession(deviceTypes: types, mediaType: .video,
                                                        position: .unspecified).devices
        if devices.isEmpty {
            menu.addItem(withTitle: "No camera found", action: nil, keyEquivalent: "")
        }
        for device in devices {
            let item = menu.addItem(withTitle: device.localizedName, action: #selector(selectCamera(_:)),
                                    keyEquivalent: "")
            item.target = self
            item.representedObject = device
            item.state = camera?.device.uniqueID == device.uniqueID ? .on : .off
        }
    }

    @objc private func selectCamera(_ item: NSMenuItem) {
        guard let device = item.representedObject as? AVCaptureDevice else { return }
        releaseCamera(.waiting)
        let token = selection
        window?.title = title + " • Requesting camera access"
        AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
            DispatchQueue.main.async {
                guard let self = self, self.selection == token else { return }
                guard granted else {
                    self.stopCamera()
                    self.cameraMessage("Allow camera access in System Settings → Privacy & Security → Camera, or use the sample.")
                    return
                }
                self.startCapture(device, token: token)
            }
        }
    }

    private func startCapture(_ device: AVCaptureDevice, token: UUID) {
        let source = PreviewCamera(device: device)
        camera = source
        window?.title = title + " • " + device.localizedName
        lastImage = ProcessInfo.processInfo.systemUptime
        source.start { [weak self] reason in
            DispatchQueue.main.async {
                guard let self = self, self.selection == token else { return }
                self.cameraLost(reason)
            }
        }
        pulse = Timer.scheduledTimer(timeInterval: 0.1, target: self,
                                     selector: #selector(displayFrame(_:)), userInfo: nil, repeats: true)
    }

    @objc private func displayFrame(_ timer: Timer) {
        guard let source = camera, let web = rehearsal else { return }
        let now = ProcessInfo.processInfo.systemUptime
        guard source.device.isConnected else { cameraLost("Camera disconnected."); return }
        guard let jpeg = source.takeFrame() else {
            if now - lastImage > 12 { cameraLost("No new picture for 12 seconds. Check the camera.") }
            return
        }
        lastImage = now
        guard !sending else { return }
        sending = true
        let token = selection
        // jpeg contains only a fixed data URI prefix and Base64 characters.
        web.evaluateJavaScript("void window.receiveCamera('\(jpeg)')") { [weak self] _, error in
            guard let self = self, self.selection == token else { return }
            self.sending = false
            if error != nil { self.cameraLost("Could not display the picture. Check the bundled rehearsal page.") }
        }
    }

    @objc private func stopCamera() { releaseCamera(.sample) }

    private func releaseCamera(_ state: SourceState) {
        selection = UUID()
        sourceState = state
        pulse?.invalidate()
        pulse = nil
        camera?.stop()
        camera = nil
        sending = false
        window?.title = state == .lost ? title + " • Camera lost" : title
        rehearsal?.evaluateJavaScript("void window.receiveCamera?.('', '\(state.rawValue)')", completionHandler: nil)
    }

    private func cameraLost(_ reason: String) {
        releaseCamera(.lost)
        cameraMessage(reason)
    }

    private func cameraMessage(_ text: String) {
        guard let window = window else { return }
        let alert = NSAlert()
        alert.messageText = "Rehearsal camera unavailable"
        alert.informativeText = text
        alert.beginSheetModal(for: window, completionHandler: nil)
    }

    func applicationWillTerminate(_ notification: Notification) { stopCamera() }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard navigationAction.targetFrame?.isMainFrame == true,
              let url = navigationAction.request.url, url.isFileURL,
              url.standardizedFileURL == document else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, let window = webView.window else {
            completionHandler(nil)
            return
        }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.allowedContentTypes = [.image, .movie]
        panel.prompt = "Use in rehearsal"
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard let window = webView.window else { completionHandler(false); return }
        let dialog = NSAlert()
        dialog.messageText = message
        dialog.addButton(withTitle: "Continue")
        dialog.addButton(withTitle: "Cancel")
        dialog.beginSheetModal(for: window) { response in completionHandler(response == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard let window = webView.window else { completionHandler(); return }
        let dialog = NSAlert()
        dialog.messageText = message
        dialog.beginSheetModal(for: window) { _ in completionHandler() }
    }
}
