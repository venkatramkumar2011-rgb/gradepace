import Capacitor
import FamilyControls
import SwiftUI
import UIKit

/// `Capacitor.Plugins.ScreenTime`: app blocking on iPhone, called from src/lib/appBlock.ts.
@objc(ScreenTimePlugin)
public class ScreenTimePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenTimePlugin"
    public let jsName = "ScreenTime"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "allow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise)
    ]

    private var allowed: Bool {
        let status = AuthorizationCenter.shared.authorizationStatus
        return status != .notDetermined && status != .denied
    }

    private func report() -> [String: Any] {
        let picked = FocusWall.selection
        return [
            "allowed": allowed,
            "apps": picked.applicationTokens.count,
            "categories": picked.categoryTokens.count,
            "sites": picked.webDomainTokens.count
        ]
    }

    @objc func status(_ call: CAPPluginCall) {
        if allowed { return call.resolve(report()) }
        // Just after launch the phone can still say "not decided" for a moment.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { call.resolve(self.report()) }
    }

    /// Apple's own question ("GradePace would like to access Screen Time"), then Face ID.
    @objc func allow(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
                call.resolve(self.report())
            } catch FamilyControlsError.authorizationCanceled {
                call.resolve(self.report())
            } catch {
                call.reject(Self.words(for: error), "NOT_ALLOWED", error)
            }
        }
    }

    private static func words(for error: Error) -> String {
        switch error as? FamilyControlsError {
        case .restricted: return "A parent or school setting on this iPhone doesn't allow it."
        case .authorizationConflict: return "Another app already controls Screen Time here. Turn it off in Settings, then try again."
        case .invalidAccountType: return "Sign in to your Apple Account in Settings first, then try again."
        case .networkError: return "You need to be online for this step. Connect, then try again."
        case .authenticationMethodUnavailable: return "Set a passcode on this iPhone first, then try again."
        default: return "Your iPhone couldn't turn it on. Try again in a moment."
        }
    }

    /// Apple's list of apps. GradePace only ever learns how many were picked.
    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.allowed else { return call.reject("Allow Screen Time first.", "NOT_ALLOWED") }
            let state = FocusWall.state
            if state.plan?.strictness == .locked, state.blocks(Date()) {
                return call.reject("You're in a Locked session. You can change this when it ends.", "LOCKED")
            }
            guard let screen = self.bridge?.viewController, screen.presentedViewController == nil else {
                return call.reject("Close what's open first.", "BUSY")
            }
            let sheet = UIHostingController(rootView: FocusAppPicker(picked: FocusWall.selection) { picked in
                screen.dismiss(animated: true)
                if let picked {
                    FocusWall.selection = picked
                    FocusWall.refresh()
                }
                call.resolve(self.report())
            })
            // Leaving goes through Cancel or Done, so the web page always hears back.
            sheet.isModalInPresentation = true
            screen.present(sheet, animated: true)
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard allowed else { return call.reject("App blocking isn't turned on yet.", "NOT_ALLOWED") }
        guard let ends = call.getDouble("endsAt"), ends / 1000 > Date().timeIntervalSince1970 else {
            return call.reject("The session is already over.", "OVER")
        }
        let breaks = (call.getArray("breaks") ?? []).compactMap { pair -> DateInterval? in
            guard let times = (pair as? [Any])?.compactMap({ ($0 as? NSNumber)?.doubleValue }),
                  times.count == 2, times[1] > times[0] else { return nil }
            return DateInterval(start: Self.date(times[0]), end: Self.date(times[1]))
        }
        let plan = FocusPlan(endsAt: Self.date(ends), strictness: Self.strictness(call), breaks: breaks)
        change(call) { $0.begin(plan, $1) }
    }

    @objc func stop(_ call: CAPPluginCall) {
        change(call) { $0.end($1) }
    }

    /// The focus times that start on their own, so they block even with the app closed.
    @objc func schedule(_ call: CAPPluginCall) {
        let items = (call.getArray("items") ?? []).compactMap { item -> FocusSchedule? in
            guard let item = item as? [String: Any], let id = item["id"] as? String,
                  let days = (item["days"] as? [Any])?.compactMap({ ($0 as? NSNumber)?.intValue }),
                  let start = (item["start"] as? NSNumber)?.intValue, let end = (item["end"] as? NSNumber)?.intValue,
                  (0..<1440).contains(start), (1..<1440).contains(end), end > start else { return nil }
            return FocusSchedule(id: id, days: days, start: start, end: end)
        }
        guard allowed || items.isEmpty else { return call.reject("App blocking isn't turned on yet.", "NOT_ALLOWED") }
        let strictness = Self.strictness(call)
        change(call) { $0.setSchedules(Array(items.prefix(10)), strictness, $1) }
    }

    private func change(_ call: CAPPluginCall, _ edit: (inout FocusState, Date) -> Void) {
        do {
            try FocusWall.change(edit)
            call.resolve()
        } catch {
            call.reject("Your iPhone couldn't set the timer, so nothing is blocked.", "NO_TIMER", error)
        }
    }

    private static func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: (ms / 1000).rounded()) }

    private static func strictness(_ call: CAPPluginCall) -> FocusPlan.Strictness {
        call.getString("strictness").flatMap(FocusPlan.Strictness.init) ?? .firm
    }
}

/// Apple's picker with a Cancel and a Done.
struct FocusAppPicker: View {
    @State var picked: FamilyActivitySelection
    let done: (FamilyActivitySelection?) -> Void
    @State private var tooMany = false

    var body: some View {
        NavigationStack {
            FamilyActivityPicker(
                headerText: "Pick apps, whole categories like Games, or websites.",
                footerText: "Leave GradePace and anything you need for class unchecked.",
                selection: $picked
            )
            .navigationTitle("Block during focus")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { done(nil) } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        if picked.applicationTokens.count > FocusWall.most || picked.webDomainTokens.count > FocusWall.most {
                            tooMany = true
                        } else {
                            done(picked)
                        }
                    }
                }
            }
            .alert("That's a lot of apps", isPresented: $tooMany) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("iPhone can block up to \(FocusWall.most) at once. Pick a whole category instead to cover more.")
            }
        }
    }
}
