// A stand-in for Safari, for test/e2e-webkit.mjs (macOS 15.4 or later).
//
// It runs the extension in WebKit's own web-extension engine, the one Safari is
// built on, through the public API a browser uses to host extensions
// (WKWebExtensionController). It has one window with one tab, and does what the
// extension asks of the browser: go back, go forward, load an address.
//
// It is not Safari: Safari's own interface, its permission prompts and its
// handling of the tab are not here. What is here is the engine: the background
// page, the extension APIs, the pages' Navigation API.
//
//   swiftc -O test/webkit-host.swift -o build/webkit-host
//   build/webkit-host <folder of the unpacked extension>
//
// It reads one JSON request per line on standard input and answers each with
// one JSON line: {"id": 1, "do": "open", "url": "..."} -> {"id": 1, "value": ...}.

import Cocoa
import WebKit

func emit(_ object: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return }
    FileHandle.standardOutput.write(data + Data("\n".utf8))
}

@MainActor
final class Tab: NSObject, WKWebExtensionTab {
    let webView: WKWebView
    weak var window: Window?
    /// What the extension asked the browser to do with the tab.
    var asked: [String] = []

    init(webView: WKWebView) {
        self.webView = webView
    }

    func window(for context: WKWebExtensionContext) -> (any WKWebExtensionWindow)? { window }
    func indexInWindow(for context: WKWebExtensionContext) -> Int { 0 }
    func webView(for context: WKWebExtensionContext) -> WKWebView? { webView }
    func title(for context: WKWebExtensionContext) -> String? { webView.title }
    func url(for context: WKWebExtensionContext) -> URL? { webView.url }
    func isLoadingComplete(for context: WKWebExtensionContext) -> Bool { !webView.isLoading }
    func isSelected(for context: WKWebExtensionContext) -> Bool { true }
    func size(for context: WKWebExtensionContext) -> CGSize { webView.frame.size }

    func loadURL(_ url: URL, for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        asked.append("load \(url.path)")
        webView.load(URLRequest(url: url))
        completionHandler(nil)
    }

    func reload(fromOrigin: Bool, for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        asked.append("reload")
        webView.reload()
        completionHandler(nil)
    }

    func goBack(for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        asked.append("back")
        webView.goBack()
        completionHandler(nil)
    }

    func goForward(for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        asked.append("forward")
        webView.goForward()
        completionHandler(nil)
    }

    func activate(for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class Window: NSObject, WKWebExtensionWindow {
    var tabs: [Tab] = []

    func tabs(for context: WKWebExtensionContext) -> [any WKWebExtensionTab] { tabs }
    func activeTab(for context: WKWebExtensionContext) -> (any WKWebExtensionTab)? { tabs.first }
    func windowType(for context: WKWebExtensionContext) -> WKWebExtension.WindowType { .normal }
    func windowState(for context: WKWebExtensionContext) -> WKWebExtension.WindowState { .normal }
    func isPrivate(for context: WKWebExtensionContext) -> Bool { false }
    func frame(for context: WKWebExtensionContext) -> CGRect { CGRect(x: 0, y: 0, width: 1200, height: 800) }

    func focus(for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class Host: NSObject, WKWebExtensionControllerDelegate, WKNavigationDelegate {
    let controller: WKWebExtensionController
    let context: WKWebExtensionContext
    let window = Window()
    let tab: Tab
    /// The tab's web view sits in a real window, placed off every screen: clicks need one.
    let glass: NSWindow
    /// A page of the extension in a web view of our own: the place to ask the extension things.
    var inside: WKWebView?
    var popup: WKWebExtension.Action?
    /// What the extension asked the browser to open.
    var opened: [String] = []
    var whenInsideIsReady: (() -> Void)?

    init(controller: WKWebExtensionController, context: WKWebExtensionContext) {
        self.controller = controller
        self.context = context

        let configuration = WKWebViewConfiguration()
        configuration.webExtensionController = controller
        configuration.websiteDataStore = .nonPersistent()
        let webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1200, height: 800), configuration: configuration)
        tab = Tab(webView: webView)
        glass = NSWindow(contentRect: NSRect(x: -20000, y: -20000, width: 1200, height: 800), styleMask: [.borderless], backing: .buffered, defer: false)
        glass.contentView = webView
        glass.orderBack(nil)
        super.init()

        tab.window = window
        window.tabs = [tab]
        controller.delegate = self
    }

    // MARK: The browser, as the extension sees it

    func webExtensionController(_ controller: WKWebExtensionController, openWindowsFor extensionContext: WKWebExtensionContext) -> [any WKWebExtensionWindow] {
        [window]
    }

    func webExtensionController(_ controller: WKWebExtensionController, focusedWindowFor extensionContext: WKWebExtensionContext) -> (any WKWebExtensionWindow)? {
        window
    }

    func webExtensionController(_ controller: WKWebExtensionController, presentActionPopup action: WKWebExtension.Action, for context: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        popup = action
        completionHandler(nil)
    }

    func webExtensionController(_ controller: WKWebExtensionController, openOptionsPageFor extensionContext: WKWebExtensionContext, completionHandler: @escaping ((any Error)?) -> Void) {
        opened.append("options")
        completionHandler(nil)
    }

    func webExtensionController(_ controller: WKWebExtensionController, openNewTabUsing configuration: WKWebExtension.TabConfiguration, for context: WKWebExtensionContext, completionHandler: @escaping ((any WKWebExtensionTab)?, (any Error)?) -> Void) {
        opened.append("tab \(configuration.url?.absoluteString ?? "")")
        completionHandler(nil, nil)
    }

    // MARK: Start

    func start() {
        controller.didOpenWindow(window)
        controller.didOpenTab(tab)
        controller.didFocusWindow(window)
        controller.didActivateTab(tab, previousActiveTab: nil)

        context.loadBackgroundContent { error in
            DispatchQueue.main.async {
                if let error = error {
                    emit(["fatal": "the background page did not load: \(error)"])
                    exit(1)
                }
                guard let configuration = self.context.webViewConfiguration else {
                    emit(["fatal": "the extension gave no configuration for its pages"])
                    exit(1)
                }
                let inside = WKWebView(frame: NSRect(x: 0, y: 0, width: 700, height: 900), configuration: configuration)
                inside.navigationDelegate = self
                self.inside = inside
                self.whenInsideIsReady = { self.ready() }
                inside.load(URLRequest(url: self.context.baseURL.appendingPathComponent("options.html")))
            }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        whenInsideIsReady?()
        whenInsideIsReady = nil
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
        emit(["fatal": "a page of the extension did not load: \(error)"])
        exit(1)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        emit(["fatal": "a page of the extension did not load: \(error)"])
        exit(1)
    }

    private func ready() {
        emit([
            "ready": true,
            "base": context.baseURL.absoluteString,
            "name": context.webExtension.displayName ?? "",
            "version": context.webExtension.displayVersion ?? "",
            "errors": errors(),
            "unsupported": context.unsupportedAPIs.sorted(),
            "commands": context.commands.map { ["name": $0.id, "key": $0.activationKey ?? "", "modifiers": $0.modifierFlags.rawValue] as [String: Any] },
        ])
    }

    private func errors() -> [String] {
        (context.webExtension.errors + context.errors).map { $0.localizedDescription }
    }

    // MARK: Requests

    func handle(_ line: String) {
        guard let data = line.data(using: .utf8), let request = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let id = request["id"] else { return }
        let answer: (Any?) -> Void = { value in emit(["id": id, "value": value ?? NSNull()]) }
        let fail: (String) -> Void = { message in emit(["id": id, "error": message]) }

        switch request["do"] as? String ?? "" {
        case "open":
            guard let url = (request["url"] as? String).flatMap(URL.init(string:)) else { return fail("no url") }
            tab.webView.load(URLRequest(url: url))
            answer(true)
        case "back": // the browser's own Back button
            tab.webView.goBack()
            answer(true)
        case "forward":
            tab.webView.goForward()
            answer(true)
        case "click-at": // a real click of the mouse in the page, at CSS coordinates
            guard let x = request["x"] as? Double, let y = request["y"] as? Double else { return fail("no point") }
            let point = NSPoint(x: x, y: Double(tab.webView.bounds.height) - y)
            for (type, number) in [(NSEvent.EventType.leftMouseDown, 1), (.leftMouseUp, 2)] {
                guard let event = NSEvent.mouseEvent(with: type, location: point, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: glass.windowNumber, context: nil, eventNumber: number, clickCount: 1, pressure: type == .leftMouseDown ? 1 : 0) else { return fail("no event") }
                if type == .leftMouseDown { tab.webView.mouseDown(with: event) } else { tab.webView.mouseUp(with: event) }
            }
            answer(true)
        case "state":
            answer([
                "url": tab.webView.url?.absoluteString ?? "",
                "title": tab.webView.title ?? "",
                "loading": tab.webView.isLoading,
                "behind": tab.webView.backForwardList.backList.count,
                "ahead": tab.webView.backForwardList.forwardList.count,
                "asked": tab.asked,
                "opened": opened,
                "errors": errors(),
            ] as [String: Any])
        case "button": // what Safari would draw in its toolbar
            guard let action = context.action(for: tab) else { return fail("the extension has no button") }
            answer(["badge": action.badgeText, "label": action.label, "enabled": action.isEnabled, "popup": action.presentsPopup] as [String: Any])
        case "click": // a click on the toolbar button
            popup = nil
            context.performAction(for: tab)
            answer(true)
        case "popup": // the address of the popup on screen, if the extension opened one
            // Asking an action for its popup's web view makes WebKit load one: only an action that presented a popup is asked.
            answer(popup?.popupWebView?.url?.absoluteString ?? "")
        case "close-popup": // also after the popup closed itself, to forget it
            popup?.closePopup()
            popup = nil
            answer(true)
        case "command": // a keyboard shortcut
            guard let command = context.commands.first(where: { $0.id == request["name"] as? String }) else { return fail("no such command") }
            context.performCommand(command)
            answer(true)
        case "eval":
            let views: [String: WKWebView?] = ["page": tab.webView, "inside": inside, "popup": popup?.popupWebView]
            guard let view = views[request["in"] as? String ?? "page"] ?? nil else { return fail("no such page") }
            view.callAsyncJavaScript(request["js"] as? String ?? "", arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .success(let value):
                    answer(JSONSerialization.isValidJSONObject([value]) ? value : String(describing: value))
                case .failure(let error):
                    fail("\((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription)")
                }
            }
        default:
            fail("unknown request")
        }
    }
}

@MainActor var host: Host?

guard CommandLine.arguments.count == 2 else {
    FileHandle.standardError.write(Data("usage: webkit-host <folder of the unpacked extension>\n".utf8))
    exit(2)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory) // no Dock icon, and never in front

Task { @MainActor in
    do {
        let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let webExtension = try await WKWebExtension(resourceBaseURL: folder)
        let context = WKWebExtensionContext(for: webExtension)
        // What a user grants in Safari's settings: the permissions, on every website.
        for permission in webExtension.requestedPermissions {
            context.setPermissionStatus(.grantedExplicitly, for: permission)
        }
        for pattern in webExtension.allRequestedMatchPatterns {
            context.setPermissionStatus(.grantedExplicitly, for: pattern)
        }
        let controller = WKWebExtensionController(configuration: .nonPersistent())
        let started = Host(controller: controller, context: context)
        host = started
        try controller.load(context)
        started.start()
    } catch {
        emit(["fatal": "the extension did not load: \(error)"])
        exit(1)
    }
}

DispatchQueue.global().async {
    while let line = readLine() {
        DispatchQueue.main.async { host?.handle(line) }
    }
    exit(0)
}

app.run()
