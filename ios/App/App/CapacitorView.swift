import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MainViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// The launch screen, kept over the app until the site has something to show, then faded into it.
/// Without this, the logo goes away first and leaves an empty page while the site loads.
final class LaunchCover: UIView, WKScriptMessageHandler {
    private static let message = "painted"
    private let logo = UIImageView(image: UIImage(named: "LaunchLogo"))
    private weak var scripts: WKUserContentController?

    static func put(over webView: WKWebView) {
        let cover = LaunchCover(frame: webView.bounds)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.backgroundColor = UIColor(named: "Paper")
        cover.logo.contentMode = .center
        cover.logo.frame = cover.bounds
        cover.logo.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.addSubview(cover.logo)
        webView.addSubview(cover)

        let scripts = webView.configuration.userContentController
        scripts.add(cover, name: message)
        scripts.addUserScript(WKUserScript(
            source: "requestAnimationFrame(() => requestAnimationFrame(() => webkit.messageHandlers.\(message)?.postMessage(1)))",
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        ))
        cover.scripts = scripts
        // Never in the way for long, even if the page can't load.
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak cover] in cover?.leave() }
    }

    func userContentController(_ scripts: WKUserContentController, didReceive message: WKScriptMessage) {
        leave()
    }

    private func leave() {
        guard let scripts else { return }
        scripts.removeScriptMessageHandler(forName: Self.message)
        self.scripts = nil
        isUserInteractionEnabled = false
        UIView.animate(withDuration: 0.45, delay: 0, options: .curveEaseOut) {
            self.alpha = 0
            if !UIAccessibility.isReduceMotionEnabled { self.logo.transform = CGAffineTransform(scaleX: 1.1, y: 1.1) }
        } completion: { _ in self.removeFromSuperview() }
    }
}
