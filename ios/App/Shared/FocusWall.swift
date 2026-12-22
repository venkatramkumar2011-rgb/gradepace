import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

/// Puts Apple's shields up and takes them down. The app and its Screen Time extensions
/// all go through here, so whichever one wakes up first leaves things right.
///
/// Apple's rules this works around: a timer has to cover at least 15 minutes, at most 20
/// can be set at once, and one only fires when the phone is next used inside it. So every
/// change (the end, a break, a 5-minute pass) gets its own day-long timer that starts at
/// that moment, and what it does depends only on the time, never on which timer it was.
enum FocusWall {
    static let group = "group.com.gradepace.app"
    /// Apple blocks at most this many apps, sites or categories at once.
    static let most = 50

    private static let shields = ManagedSettingsStore(named: .init("gradepace-focus"))
    private static let timers = DeviceActivityCenter()
    private static let shared = UserDefaults(suiteName: group)
    private static let once = "gradepace-at-"
    private static let daily = "gradepace-daily-"

    // MARK: Shared storage

    static var state: FocusState {
        get { read("focus-state") ?? FocusState() }
        set { write(newValue, "focus-state") }
    }

    /// The apps, categories and sites picked in Apple's list. Only the phone knows which they are.
    static var selection: FamilyActivitySelection {
        get { read("focus-selection") ?? FamilyActivitySelection() }
        set { write(newValue, "focus-selection") }
    }

    static func key<T: Encodable>(_ token: T) -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return (try? encoder.encode(token)) ?? Data()
    }

    private static func read<T: Decodable>(_ name: String) -> T? {
        shared?.data(forKey: name).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }

    private static func write<T: Encodable>(_ value: T, _ name: String) {
        shared?.set(try? JSONEncoder().encode(value), forKey: name)
    }

    // MARK: Changes

    /// Makes a change, then sets the timers and the shields to match it.
    /// Throws, with nothing blocked, if the phone won't set the timer that ends it:
    /// better no blocking than apps that never open again.
    static func change(_ edit: (inout FocusState, Date) -> Void) throws {
        let now = Date()
        var next = state
        edit(&next, now)
        next.settle(now)
        // Saved first: a timer can wake an extension right away, and it reads this.
        state = next
        do {
            try setTimers(next, now)
        } catch {
            next.plan = nil
            state = next
            shields.clearAllSettings()
            throw error
        }
        show(next, now)
    }

    /// Brings everything up to date with the clock. `running` is the timer that just fired.
    static func refresh(running: DeviceActivityName? = nil) {
        guard shared?.data(forKey: "focus-state") != nil else { return }
        let now = Date()
        var next = state
        next.settle(now)
        state = next
        show(next, now)
        try? setTimers(next, now, keep: running)
    }

    /// The shields alone, for when a timer ends or is taken away.
    static func redraw() {
        let now = Date()
        var next = state
        next.settle(now)
        show(next, now)
    }

    private static func show(_ state: FocusState, _ now: Date) {
        guard state.blocks(now) else { return shields.clearAllSettings() }
        let picked = selection
        let apps = blocked(picked.applicationTokens, .app, state, now)
        let sites = blocked(picked.webDomainTokens, .site, state, now)
        let categories = blocked(picked.categoryTokens, .category, state, now)
        // An app given 5 minutes stays open even when its whole category is blocked too.
        let openApps = picked.applicationTokens.subtracting(apps)
        let openSites = picked.webDomainTokens.subtracting(sites)
        shields.shield.applications = apps.isEmpty ? nil : apps
        shields.shield.webDomains = sites.isEmpty ? nil : sites
        shields.shield.applicationCategories = categories.isEmpty ? nil : .specific(categories, except: openApps)
        shields.shield.webDomainCategories = categories.isEmpty ? nil : .specific(categories, except: openSites)
    }

    /// What was picked, minus what has a 5-minute pass. iPhone can hand out a new token for the
    /// same app, so a pass that matches nothing opens all of that kind instead of doing nothing.
    private static func blocked<T: Encodable & Hashable>(_ tokens: Set<T>, _ kind: FocusState.Pass.Kind, _ state: FocusState, _ now: Date) -> Set<T> {
        let open = Set(state.passes.filter { $0.kind == kind && $0.until > now }.map(\.key))
        guard !open.isEmpty else { return tokens }
        return open.isSubset(of: tokens.map(key)) ? tokens.filter { !open.contains(key($0)) } : []
    }

    // MARK: Timers

    private static func setTimers(_ state: FocusState, _ now: Date, keep: DeviceActivityName? = nil) throws {
        var wanted: [(name: DeviceActivityName, when: DeviceActivitySchedule)] = []
        let changes = state.changes(now).map { ($0, DeviceActivityName(once + String(Int($0.timeIntervalSince1970)))) }
        // The end of the session comes first, so it never misses out on one of the 20.
        for (date, name) in changes.prefix(max(1, 19 - state.schedules.count)) {
            wanted.append((name, DeviceActivitySchedule(
                intervalStart: parts(date), intervalEnd: parts(date.addingTimeInterval(86_400)), repeats: false)))
        }
        for s in state.schedules {
            // The times are in the name, so an edited focus time is a new timer.
            let end = max(s.end, s.start + 15) % 1440
            wanted.append((DeviceActivityName("\(daily)\(s.id)-\(s.start)-\(s.end)"), DeviceActivitySchedule(
                intervalStart: DateComponents(hour: s.start / 60, minute: s.start % 60),
                intervalEnd: DateComponents(hour: end / 60, minute: end % 60), repeats: true)))
        }
        let running = Set(timers.activities)
        let names = Set(wanted.map(\.name))
        let old = running.filter { ours($0) && !names.contains($0) && $0 != keep }
        if !old.isEmpty { timers.stopMonitoring(Array(old)) }
        for timer in wanted where !running.contains(timer.name) {
            try timers.startMonitoring(timer.name, during: timer.when)
        }
    }

    private static func ours(_ name: DeviceActivityName) -> Bool {
        name.rawValue.hasPrefix(once) || name.rawValue.hasPrefix(daily)
    }

    private static func parts(_ date: Date) -> DateComponents {
        Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
    }
}
