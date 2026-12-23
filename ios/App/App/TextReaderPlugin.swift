import Capacitor
import UIKit

/// `Capacitor.Plugins.TextReader` for the grade scanner (src/lib/nativeOcr.ts).
@objc(TextReaderPlugin)
public class TextReaderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TextReaderPlugin"
    public let jsName = "TextReader"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]

    /// `image`: a base64 JPEG or PNG, already turned the right way up.
    @objc func read(_ call: CAPPluginCall) {
        guard let base64 = call.getString("image"),
              let data = Data(base64Encoded: base64),
              let image = UIImage(data: data)?.cgImage else {
            call.reject("That picture couldn't be opened.", "BAD_IMAGE")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let words = try TextReader.words(in: image).map { word -> [String: Any] in
                    ["text": word.text, "conf": word.conf, "x0": word.x0, "y0": word.y0, "x1": word.x1, "y1": word.y1]
                }
                call.resolve(["words": words])
            } catch {
                call.reject("The text reader stopped.", "READ_FAILED", error)
            }
        }
    }
}

/// Capacitor's web view plus the features written for GradePace itself.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TextReaderPlugin())
        bridge?.registerPluginInstance(ScreenTimePlugin())
        bridge?.registerPluginInstance(HomeWidgetPlugin())
        // In case a session ended while the phone was off.
        FocusWall.refresh()
        // GradePace's paper color while the site loads, instead of a white flash.
        // The same colors as THEME_COLORS in src/lib/theme.ts; the launch screen uses them too.
        let paper = UIColor(named: "Paper")
        webView?.isOpaque = false
        webView?.backgroundColor = paper
        webView?.scrollView.backgroundColor = paper
        if let webView { LaunchCover.put(over: webView) }
    }
}
