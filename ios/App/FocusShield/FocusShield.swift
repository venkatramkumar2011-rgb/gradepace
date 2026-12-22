import ManagedSettings
import ManagedSettingsUI
import UIKit

/// What a blocked app shows instead of itself. Same words as FocusShield.java on Android.
class FocusShield: ShieldConfigurationDataSource {
    override func configuration(shielding application: Application) -> ShieldConfiguration {
        shield(application.localizedDisplayName, application.token.map(FocusWall.key))
    }

    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
        shield(application.localizedDisplayName, category.token.map(FocusWall.key))
    }

    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        shield(webDomain.domain, webDomain.token.map(FocusWall.key))
    }

    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
        shield(webDomain.domain, category.token.map(FocusWall.key))
    }

    private func shield(_ name: String?, _ key: Data?) -> ShieldConfiguration {
        let now = Date()
        let state = FocusWall.state
        let app = name ?? "This app"
        guard let plan = state.plan, state.blocks(now) else {
            return look("You're free", "This block of focus is over.", main: "Open it")
        }
        if let key, state.isAsking(key, now) {
            return look("Still want it?", "Take three slow seconds. If \(app) can't wait, tap below.",
                        main: "Back to studying", other: "Yes, for 5 minutes")
        }
        let until = plan.opensAt(now).formatted(date: .omitted, time: .shortened)
        return look("You're focusing", "\(app) is blocked until \(until).",
                    main: "Back to studying", other: plan.strictness == .locked ? nil : "Use it for 5 minutes")
    }

    private func look(_ title: String, _ line: String, main: String, other: String? = nil) -> ShieldConfiguration {
        let night = UIColor(red: 12 / 255, green: 37 / 255, blue: 51 / 255, alpha: 1)
        let cream = UIColor(red: 245 / 255, green: 238 / 255, blue: 221 / 255, alpha: 1)
        let mist = UIColor(red: 183 / 255, green: 207 / 255, blue: 221 / 255, alpha: 1)
        let sun = UIColor(red: 243 / 255, green: 148 / 255, blue: 107 / 255, alpha: 1)
        return ShieldConfiguration(
            backgroundColor: night,
            icon: UIImage(named: "LaunchLogo"),
            title: .init(text: title, color: cream),
            subtitle: .init(text: line, color: mist),
            primaryButtonLabel: .init(text: main, color: night),
            primaryButtonBackgroundColor: sun,
            secondaryButtonLabel: other.map { .init(text: $0, color: cream) }
        )
    }
}
