import SwiftUI
import Capacitor
import WidgetKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SledBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// Registers the small in-app plugin that tells the home-screen widget the app's language and last opened spot.
class SledBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
    }
}

// JS: Capacitor.Plugins.WidgetBridge.set({lang, spot}). Saved in the shared App Group, then the widget redraws.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)]
    @objc func set(_ call: CAPPluginCall) {
        let d = UserDefaults(suiteName: "group.com.apphub12.sledradar")
        var changed = false
        for k in ["lang", "spot"] {
            if let v = call.getString(k), d?.string(forKey: k) != v { d?.set(v, forKey: k); changed = true }
        }
        if changed { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve(["ok": d != nil])
    }
}
