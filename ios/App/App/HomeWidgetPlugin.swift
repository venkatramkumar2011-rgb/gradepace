import Capacitor
import WidgetKit

/// `Capacitor.Plugins.HomeWidget`: hands the widget what to show. Called from src/lib/homeWidget.ts.
@objc(HomeWidgetPlugin)
public class HomeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HomeWidgetPlugin"
    public let jsName = "HomeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]

    /// `snapshot`: JSON text, read by WidgetSnapshot.
    @objc func update(_ call: CAPPluginCall) {
        guard let text = call.getString("snapshot"), WidgetSnapshot(json: Data(text.utf8)) != nil else {
            return call.reject("That couldn't be read.", "BAD_SNAPSHOT")
        }
        WidgetSnapshot.save(Data(text.utf8))
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// Signed out: the widget forgets the grades too.
    @objc func clear(_ call: CAPPluginCall) {
        WidgetSnapshot.save(nil)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
