import Foundation

/// What the Home Screen widget shows: made by `widgetSnapshot` in src/lib/homeWidget.ts,
/// handed over whenever GradePace is open, and kept on the phone.
struct WidgetSnapshot: Codable, Equatable {
    struct Due: Codable, Equatable, Identifiable {
        var id: String
        var title: String
        var course: String
        /// The class color, 0 to 360.
        var hue: Double
        /// "2026-12-24".
        var date: String
        /// "91.3%", and what it means: "needed on what's left".
        var need: String
        var label: String
        /// Both in a few words: "Need 91.3%".
        var short: String
        /// "ok", "warn" or "bad".
        var tone: String
        /// What the number is, short enough to sit under it on the sun: "needed".
        /// This and the two below are missing from lists made before December 2026.
        var tag: String?
        /// How much of the sun's rays are lit: the grade so far, 0 to 1.
        var lit: Double?
        /// How far the flowers have climbed: 1 is at the goal.
        var bloom: Double?
    }

    /// How many rays the widget's sun has. The pictures are painted to match.
    static let rays = 40

    /// Whole rays, so the light never stops halfway across one.
    static func litRays(_ lit: Double) -> Int { Int((min(1, max(0, lit)) * Double(rays)).rounded()) }

    /// Which flower picture to show, 1 to 6, or nil for none. They only meet over the arch (6) at the goal.
    static func flowers(_ bloom: Double) -> Int? {
        if bloom <= 0 { return nil }
        if bloom >= 1 { return 6 }
        return ([0.24, 0.36, 0.48, 0.6, 0.72].lastIndex { $0 <= bloom } ?? 0) + 1
    }

    var due: [Due]
    /// True while only the sample classes are there.
    var sample: Bool

    init(due: [Due], sample: Bool) {
        self.due = due
        self.sample = sample
    }

    init?(json: Data) {
        guard let read = try? JSONDecoder().decode(WidgetSnapshot.self, from: json) else { return nil }
        self = read
    }

    /// Work due on the day of `now` or later. The list was made earlier, so days may have passed.
    func ahead(_ now: Date, _ calendar: Calendar = .current) -> [Due] {
        due.filter { (Self.days($0.date, now, calendar) ?? -1) >= 0 }
    }

    static func days(_ date: String, _ now: Date, _ calendar: Calendar = .current) -> Int? {
        guard let day = day(date, calendar) else { return nil }
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: day)).day
    }

    /// "Today", "Tomorrow", "Thursday" within a week, then "Jan 4".
    static func dayName(_ date: String, _ now: Date, _ calendar: Calendar = .current) -> String {
        guard let day = day(date, calendar), let left = days(date, now, calendar) else { return "" }
        switch left {
        case 0: return "Today"
        case 1: return "Tomorrow"
        case 2...6: return day.formatted(.dateTime.weekday(.wide))
        default: return day.formatted(.dateTime.month(.abbreviated).day())
        }
    }

    /// The same in less space: "Today", "Tmrw", "Thu", "Jan 4".
    static func shortDay(_ date: String, _ now: Date, _ calendar: Calendar = .current) -> String {
        guard let day = day(date, calendar), let left = days(date, now, calendar) else { return "" }
        if left == 1 { return "Tmrw" }
        return (2...6).contains(left) ? day.formatted(.dateTime.weekday(.abbreviated)) : dayName(date, now, calendar)
    }

    private static func day(_ date: String, _ calendar: Calendar) -> Date? {
        let p = date.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        // Noon, so a clock change never moves it to another day.
        return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: 12))
    }

    // MARK: Shared storage

    private static let key = "widget-snapshot"
    private static var shared: UserDefaults? { UserDefaults(suiteName: "group.com.gradepace.app") }

    static func save(_ json: Data?) { shared?.set(json, forKey: key) }
    static func load() -> WidgetSnapshot? { shared?.data(forKey: key).flatMap(WidgetSnapshot.init(json:)) }
}
