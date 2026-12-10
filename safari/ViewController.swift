//
//  ViewController.swift
//  Forward Tree: the window of the app that carries the Safari extension.
//
//  scripts/safari.sh puts this file in place of the one Apple's converter
//  writes. The window is a web page (Resources/Base.lproj/Main.html): this code
//  tells it the platform, the version and whether the extension is on in
//  Safari, opens Safari's settings when the page asks, and sends links to the
//  browser.
//

import SafariServices
import WebKit

#if os(iOS)
import UIKit
typealias PlatformViewController = UIViewController
#elseif os(macOS)
import Cocoa
typealias PlatformViewController = NSViewController
#endif

let extensionBundleIdentifier = (Bundle.main.bundleIdentifier ?? "me.1vcian.ForwardTree") + ".Extension"

class ViewController: PlatformViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    private var pageIsReady = false

    override func viewDidLoad() {
        super.viewDidLoad()

        webView.navigationDelegate = self
        webView.configuration.userContentController.add(self, name: "controller")

        // Coming back from Safari's settings, show the new state at once.
#if os(iOS)
        NotificationCenter.default.addObserver(self, selector: #selector(askSafari), name: UIApplication.didBecomeActiveNotification, object: nil)
#elseif os(macOS)
        NotificationCenter.default.addObserver(self, selector: #selector(askSafari), name: NSApplication.didBecomeActiveNotification, object: nil)
#endif

        webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

#if os(macOS)
    // The storyboard's window is the small fixed one of the converter's template.
    override func viewWillAppear() {
        super.viewWillAppear()
        guard let window = view.window, !window.styleMask.contains(.resizable) else { return }
        window.styleMask.insert([.resizable, .miniaturizable])
        window.contentMinSize = NSSize(width: 380, height: 480)
        window.setContentSize(NSSize(width: 840, height: 700))
        window.center()
    }
#endif

    // MARK: - What the page is told

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageIsReady = true
        show(enabled: nil)
        askSafari()
    }

    @objc private func askSafari() {
        guard pageIsReady else { return }
        let answer: (SFSafariExtensionState?, Error?) -> Void = { state, error in
            let enabled = error == nil ? state?.isEnabled : nil
            DispatchQueue.main.async { self.show(enabled: enabled) }
        }
#if os(iOS)
        SFSafariExtensionManager.getStateOfExtension(withIdentifier: extensionBundleIdentifier, completionHandler: answer)
#elseif os(macOS)
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier, completionHandler: answer)
#endif
    }

    private func show(enabled: Bool?) {
#if os(iOS)
        let platform = UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone"
#elseif os(macOS)
        let platform = "mac"
#endif
        var state: [String: Any] = [
            "platform": platform,
            "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
        ]
        if let enabled = enabled {
            state["enabled"] = enabled
        }
        guard let data = try? JSONSerialization.data(withJSONObject: state), let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("app.show(\(json))")
    }

    // MARK: - What the page asks for

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.body as? String == "open-settings" else { return }
        let done: (Error?) -> Void = { error in
            guard error != nil else { return }
            DispatchQueue.main.async { self.webView.evaluateJavaScript("app.settingsDidNotOpen()") }
        }
#if os(iOS)
        SFSafariSettings.openExtensionsSettings(forIdentifiers: [extensionBundleIdentifier], completionHandler: done)
#elseif os(macOS)
        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier, completionHandler: done)
#endif
    }

    // Links (the privacy policy, the source code) open in the browser, not in this window.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url, url.scheme == "https" else {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
#if os(iOS)
        UIApplication.shared.open(url)
#elseif os(macOS)
        NSWorkspace.shared.open(url)
#endif
    }

}
