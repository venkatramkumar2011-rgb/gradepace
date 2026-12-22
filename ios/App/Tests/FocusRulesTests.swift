import Foundation

// Plain asserts, so the rules can be tested without a simulator: `npm run test:ios`.
@main
enum FocusRulesTests {
    static var ran = 0
    static func check(_ name: String, _ ok: Bool, line: Int = #line) {
        ran += 1
        if !ok { print("FAILED (line \(line)): \(name)"); exit(1) }
    }

    static func main() {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "America/Detroit")!
        // Tuesday, December 22, 2026.
        func at(_ h: Int, _ m: Int = 0, _ s: Int = 0, day: Int = 22) -> Date {
            cal.date(from: DateComponents(year: 2026, month: 12, day: day, hour: h, minute: m, second: s))!
        }
        let app = Data("tiktok".utf8), other = Data("games".utf8)

        // A plain session.
        var s = FocusState()
        s.begin(FocusPlan(endsAt: at(16, 45), strictness: .gentle), at(16), cal)
        check("blocks during", s.blocks(at(16, 10)))
        check("open at the end", !s.blocks(at(16, 45)))
        check("changes: only the end", s.changes(at(16)) == [at(16, 45)])
        s.settle(at(16, 45), cal)
        check("gone after the end", s.plan == nil)

        // Gentle: one tap, five minutes, then blocked again.
        s.begin(FocusPlan(endsAt: at(17), strictness: .gentle), at(16), cal)
        s.wants(.app, app, at(16, 10))
        check("gentle opens at once", s.passes.map(\.until) == [at(16, 15)])
        check("changes: end first, then the pass", s.changes(at(16, 10)) == [at(17), at(16, 15)])
        s.begin(FocusPlan(endsAt: at(17), strictness: .gentle), at(16, 12), cal)
        check("reopening the app keeps the pass", s.passes.count == 1)
        s.settle(at(16, 15), cal)
        check("the pass runs out", s.passes.isEmpty && s.blocks(at(16, 15)))

        // Firm: asks, and a quick second tap doesn't count.
        s.begin(FocusPlan(endsAt: at(18), strictness: .firm), at(17), cal)
        s.wants(.app, app, at(17, 1))
        check("firm asks first", s.passes.isEmpty && s.isAsking(app, at(17, 1)))
        check("asking is about one app", !s.isAsking(other, at(17, 1)))
        s.wants(.app, app, at(17, 1, 2))
        check("too soon", s.passes.isEmpty)
        s.wants(.app, app, at(17, 1, 3))
        check("after three seconds", s.passes.count == 1 && s.ask == nil)
        s.wants(.category, other, at(17, 5))
        s.wants(.category, other, at(17, 7))
        check("an old question starts over", s.passes.count == 1 && s.isAsking(other, at(17, 7)))

        // Locked never opens.
        s.begin(FocusPlan(endsAt: at(19), strictness: .locked), at(18), cal)
        s.wants(.app, app, at(18, 1))
        s.wants(.app, app, at(18, 1, 30))
        check("locked", s.passes.isEmpty && s.ask == nil && s.blocks(at(18, 2)))

        // Pomodoro breaks.
        s = FocusState()
        let rest = [DateInterval(start: at(16, 25), end: at(16, 30)), DateInterval(start: at(16, 55), end: at(17))]
        s.begin(FocusPlan(endsAt: at(17, 25), strictness: .firm, breaks: rest), at(16), cal)
        check("break opens", !s.blocks(at(16, 25)) && !s.blocks(at(16, 29, 59)))
        check("round two blocks", s.blocks(at(16, 30)))
        check("opens at the break", s.plan!.opensAt(at(16, 10)) == at(16, 25) && s.plan!.opensAt(at(17, 5)) == at(17, 25))
        check("changes in order", s.changes(at(16, 26)) == [at(17, 25), at(16, 30), at(16, 55), at(17)])

        // Focus times that start on their own.
        let nights = FocusSchedule(id: "n", days: [0, 1, 2, 3, 4], start: 19 * 60, end: 21 * 60)
        s = FocusState()
        s.setSchedules([nights], .firm, at(18), cal)
        check("not yet", s.plan == nil)
        s.settle(at(19), cal)
        check("starts on time", s.plan == FocusPlan(endsAt: at(21), strictness: .firm, schedule: "n"))
        s.end(at(19, 5), cal)
        check("opening the app doesn't stop it", s.plan != nil)
        s.settle(at(21), cal)
        check("ends on time", s.plan == nil)
        s.settle(at(19, day: 25), cal)
        check("not on Friday", s.plan == nil)

        // Ending a session early inside the window: it doesn't start again.
        s.settle(at(19), cal)
        s.begin(FocusPlan(endsAt: at(21), strictness: .firm), at(19, 10), cal)
        s.end(at(19, 30), cal)
        check("ended early stays ended", s.plan == nil)
        s.settle(at(20), cal)
        check("still ended", s.plan == nil)
        s.settle(at(19, day: 23), cal)
        check("back the next night", s.plan?.endsAt == at(21, day: 23))

        // A session from before the window hands over to it.
        s = FocusState()
        s.setSchedules([nights], .gentle, at(18), cal)
        s.begin(FocusPlan(endsAt: at(19, 30), strictness: .locked), at(18, 45), cal)
        s.settle(at(19), cal)
        check("the session finishes first", s.plan?.endsAt == at(19, 30))
        s.settle(at(19, 30), cal)
        check("then the focus time", s.plan == FocusPlan(endsAt: at(21), strictness: .gentle, schedule: "n"))
        s.setSchedules([], .gentle, at(20), cal)
        check("removing it stops it", s.plan == nil)

        // Locked can't be loosened by editing the focus time.
        s = FocusState()
        s.setSchedules([nights], .locked, at(19, 10), cal)
        s.setSchedules([], .gentle, at(19, 20), cal)
        check("locked stays", s.blocks(at(19, 20)) && s.plan?.strictness == .locked)

        // Survives being saved.
        let copy = try! PropertyListDecoder().decode(FocusState.self, from: PropertyListEncoder().encode(s))
        check("saves and loads", copy == s)

        // The night the clocks change.
        let sunday = FocusSchedule(id: "s", days: [0], start: 60, end: 240)
        let spring = cal.date(from: DateComponents(year: 2027, month: 3, day: 14, hour: 12))!
        check("daylight saving", sunday.window(spring, cal)!.duration == 2 * 3600)

        // The widget's days, counted from whenever it's drawn.
        let here = Calendar.current
        func on(_ d: Int, _ h: Int) -> Date { here.date(from: DateComponents(year: 2026, month: 12, day: d, hour: h))! }
        func due(_ id: String, _ date: String) -> WidgetSnapshot.Due {
            .init(id: id, title: id, course: "Algebra II", hue: 262, date: date, need: "91.3%", label: "needed", short: "Need 91.3%", tone: "ok")
        }
        let list = WidgetSnapshot(due: [due("a", "2026-12-23"), due("b", "2026-12-24"), due("c", "2027-01-04")], sample: false)
        check("late at night, still tomorrow", WidgetSnapshot.dayName("2026-12-23", on(22, 23)) == "Tomorrow")
        check("rolls over at midnight", WidgetSnapshot.dayName("2026-12-23", on(23, 0)) == "Today")
        check("weekday within a week", WidgetSnapshot.dayName("2026-12-28", on(22, 9)) == "Monday")
        check("then the date", WidgetSnapshot.dayName("2026-12-29", on(22, 9)) == "Dec 29")
        check("short days", ["2026-12-22", "2026-12-23", "2026-12-24", "2027-01-04"].map { WidgetSnapshot.shortDay($0, on(22, 9)) } == ["Today", "Tmrw", "Thu", "Jan 4"])
        check("due today stays all day", list.ahead(on(23, 23)).map(\.id) == ["a", "b", "c"])
        check("past work drops off", list.ahead(on(24, 0)).map(\.id) == ["b", "c"])
        check("nothing left", list.ahead(on(31, 0).addingTimeInterval(9 * 86_400)).isEmpty)
        check("a bad date is ignored", WidgetSnapshot(due: [due("x", "soon")], sample: false).ahead(on(22, 9)).isEmpty)
        check("reads what the website sends", WidgetSnapshot(json: Data(#"{"due":[{"id":"1","title":"T","course":"C","hue":201,"date":"2026-12-26","need":"91.3%","label":"l","short":"s","tone":"warn"}],"sample":true}"#.utf8))?.due.first?.hue == 201)
        check("reads the picture too", WidgetSnapshot(json: Data(#"{"due":[{"id":"1","title":"T","course":"C","hue":201,"date":"2026-12-26","need":"91.3%","label":"l","short":"s","tone":"warn","tag":"needed","lit":0.88,"bloom":0.7}],"sample":true}"#.utf8))?.due.first?.lit == 0.88)
        check("whole rays only", [0, 0.881, 1, 1.2, -1].map(WidgetSnapshot.litRays) == [0, 35, 40, 40, 0])
        check("flowers meet only at the goal", [0, 0.2, 0.5, 0.99, 1].map(WidgetSnapshot.flowers) == [nil, 1, 3, 5, 6])
        check("rubbish is refused", WidgetSnapshot(json: Data("hi".utf8)) == nil)
        print("\(ran) iPhone checks passed")
    }
}
