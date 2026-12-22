import Foundation
import ManagedSettings

/// The buttons on the screen that covers a blocked app.
class FocusShieldAction: ShieldActionDelegate {
    override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        completionHandler(answer(action, .app, FocusWall.key(application)))
    }

    override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        completionHandler(answer(action, .category, FocusWall.key(category)))
    }

    override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        completionHandler(answer(action, .site, FocusWall.key(webDomain)))
    }

    /// `.close` leaves the app; `.defer` has the phone draw the shield again, or drop it if it's gone.
    private func answer(_ action: ShieldAction, _ kind: FocusState.Pass.Kind, _ key: Data) -> ShieldActionResponse {
        guard FocusWall.state.blocks(Date()) else {
            // The session ended but the shield was still up: clear it now.
            FocusWall.refresh()
            return .defer
        }
        guard action == .secondaryButtonPressed else { return .close }
        do {
            try FocusWall.change { $0.wants(kind, key, $1) }
        } catch {
            // No timer to end the 5 minutes: FocusWall has opened everything instead.
        }
        return .defer
    }
}
