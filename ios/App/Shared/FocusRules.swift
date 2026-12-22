import Foundation

/// What a focus session blocks, and when. The iPhone half of FocusRules.java.
/// Nothing from Apple's Screen Time in here, so it runs in plain tests on a Mac
/// (Tests/FocusRulesTests.swift, `npm run test:ios`).
struct FocusPlan: Codable, Equatable {
    enum Strictness: String, Codable { case gentle, firm, locked }

    var endsAt: Date
    var strictness: Strictness
    /// Pomodoro breaks: everything is open during one.
    var breaks: [DateInterval] = []
    /// Set when a repeating focus time started this on its own, with the app closed.
    var schedule: String?

    func isOver(_ now: Date) -> Bool { now >= endsAt }
    func onBreak(_ now: Date) -> Bool { breaks.contains { $0.start <= now && now < $0.end } }

    /// When the apps next open: the next break, or the end.
    func opensAt(_ now: Date) -> Date {
        breaks.map(\.start).filter { $0 > now && $0 < endsAt }.min() ?? endsAt
    }
}

/// A focus time that repeats every week and starts on its own (`FocusSchedule` in src/lib/focus.ts).
struct FocusSchedule: Codable, Equatable {
    var id: String
    /// 0 = Sunday ... 6 = Saturday.
    var days: [Int]
    /// Minutes after midnight; the end is later the same day.
    var start: Int
    var end: Int

    /// Its window on the day of `now`, or nil when it doesn't run that day.
    func window(_ now: Date, _ calendar: Calendar) -> DateInterval? {
        guard end > start, days.contains(calendar.component(.weekday, from: now) - 1),
              let from = calendar.date(bySettingHour: start / 60, minute: start % 60, second: 0, of: now),
              let to = calendar.date(bySettingHour: end / 60, minute: end % 60, second: 0, of: now),
              to > from else { return nil }
        return DateInterval(start: from, end: to)
    }
}

/// Everything the app and its extensions share about blocking.
struct FocusState: Codable, Equatable {
    /// One thing let through for a few minutes. `key` is Apple's private token for it.
    struct Pass: Codable, Equatable {
        enum Kind: String, Codable { case app, category, site }
        var kind: Kind
        var key: Data
        var until: Date
    }
    struct Ask: Codable, Equatable {
        var key: Data
        var at: Date
    }

    /// How long "use it for 5 minutes" lasts.
    static let passLength: TimeInterval = 5 * 60
    /// Firm: how long to wait before the second tap counts.
    static let pause: TimeInterval = 3
    /// Firm: after this the question starts over.
    static let askLasts: TimeInterval = 60

    var plan: FocusPlan?
    var schedules: [FocusSchedule] = []
    var scheduleStrictness: FocusPlan.Strictness = .firm
    /// Schedule windows that already had a session, by schedule id, until the window ends.
    var handled: [String: Date] = [:]
    var passes: [Pass] = []
    var ask: Ask?

    /// Clears what has run out, and starts a repeating focus time whose window is open.
    mutating func settle(_ now: Date, _ calendar: Calendar = .current) {
        if plan?.isOver(now) == true { plan = nil }
        handled = handled.filter { $0.value > now }
        if plan == nil {
            for s in schedules where handled[s.id] == nil {
                guard let w = s.window(now, calendar), w.start <= now, now < w.end else { continue }
                plan = FocusPlan(endsAt: w.end, strictness: scheduleStrictness, schedule: s.id)
                break
            }
        }
        passes = plan == nil ? [] : passes.filter { $0.until > now }
        if plan == nil || (ask.map { now.timeIntervalSince($0.at) > Self.askLasts } ?? false) { ask = nil }
    }

    /// A session started in the app. Like on the web, it takes the place of any window it starts in.
    mutating func begin(_ next: FocusPlan, _ now: Date, _ calendar: Calendar = .current) {
        for s in schedules {
            if let w = s.window(now, calendar), w.start <= now, now < w.end { handled[s.id] = w.end }
        }
        // The same session again (the app was reopened) keeps the minutes already given.
        if plan?.endsAt != next.endsAt {
            passes = []
            ask = nil
        }
        plan = next
        settle(now, calendar)
    }

    /// The app's session ended. A focus time that started on its own keeps going.
    mutating func end(_ now: Date, _ calendar: Calendar = .current) {
        if plan?.schedule == nil { plan = nil }
        settle(now, calendar)
    }

    mutating func setSchedules(_ next: [FocusSchedule], _ strictness: FocusPlan.Strictness, _ now: Date, _ calendar: Calendar = .current) {
        guard next != schedules || strictness != scheduleStrictness else { return settle(now, calendar) }
        schedules = next
        scheduleStrictness = strictness
        // Locked can't be loosened halfway through.
        if plan?.schedule != nil, plan?.strictness != .locked { plan = nil }
        settle(now, calendar)
    }

    func blocks(_ now: Date) -> Bool {
        guard let plan else { return false }
        return !plan.isOver(now) && !plan.onBreak(now)
    }

    func isAsking(_ key: Data, _ now: Date) -> Bool {
        guard plan?.strictness == .firm, let ask, ask.key == key else { return false }
        return now.timeIntervalSince(ask.at) <= Self.askLasts
    }

    /// "Use it for 5 minutes" was tapped. Gentle opens it, Firm asks once more, Locked never does.
    mutating func wants(_ kind: Pass.Kind, _ key: Data, _ now: Date) {
        guard blocks(now), let plan else { return }
        switch plan.strictness {
        case .locked:
            return
        case .firm:
            guard isAsking(key, now), let ask else {
                self.ask = Ask(key: key, at: now)
                return
            }
            guard now.timeIntervalSince(ask.at) >= Self.pause else { return }
        case .gentle:
            break
        }
        ask = nil
        passes.removeAll { $0.key == key }
        passes.append(Pass(kind: kind, key: key, until: now.addingTimeInterval(Self.passLength)))
    }

    /// Later moments when what's blocked changes. The end is first: it matters most.
    func changes(_ now: Date) -> [Date] {
        guard let plan, plan.endsAt > now else { return [] }
        let others = passes.map(\.until) + plan.breaks.flatMap { [$0.start, $0.end] }
        let later = Set(others.filter { $0 > now && $0 < plan.endsAt })
        return [plan.endsAt] + later.sorted()
    }
}
