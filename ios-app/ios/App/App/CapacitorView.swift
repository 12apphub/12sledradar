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

// JS: Capacitor.Plugins.WidgetBridge.set({lang, spot}). Saved in the shared keychain item, then the widget redraws.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)]
    @objc func set(_ call: CAPPluginCall) {
        var o = Shared.get(), changed = false
        for k in ["lang", "spot"] {
            if let v = call.getString(k), o[k] != v { o[k] = v; changed = true }
        }
        if changed { Shared.set(o); WidgetCenter.shared.reloadAllTimelines() }
        call.resolve(["ok": true])
    }
}

// Shared between the app and the widget through the keychain (both list the same keychain group first).
enum Shared {
    static func get() -> [String: String] {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "sledradar.widget",
                                kSecAttrAccount as String: "prefs", kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data,
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: String] else { return [:] }
        return o
    }
    static func set(_ o: [String: String]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "sledradar.widget", kSecAttrAccount as String: "prefs"]
        if SecItemUpdate(base as CFDictionary, [kSecValueData as String: d] as CFDictionary) == errSecItemNotFound {
            var add = base; add[kSecValueData as String] = d; add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(add as CFDictionary, nil)
        }
    }
}
