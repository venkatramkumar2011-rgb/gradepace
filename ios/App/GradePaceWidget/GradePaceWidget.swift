import SwiftUI
import UIKit
import WidgetKit

@main
struct GradePaceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NextUp", provider: Provider()) { NextUpView(entry: $0) }
            .configurationDisplayName("Next up")
            .description("What's due next, and the grade you need in that class.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct Entry: TimelineEntry {
    let date: Date
    /// Nil until GradePace has been opened once (or after signing out).
    let snapshot: WidgetSnapshot?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snapshot: .example(Date())) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        let saved = WidgetSnapshot.load()
        completion(Entry(date: Date(), snapshot: context.isPreview ? saved ?? .example(Date()) : saved))
    }

    /// One entry now and one at each midnight for a week, so "Tomorrow" turns into "Today" by itself.
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let snapshot = WidgetSnapshot.load(), now = Date(), calendar = Calendar.current
        let midnights = (1...7).compactMap { calendar.date(byAdding: .day, value: $0, to: calendar.startOfDay(for: now)) }
        completion(Timeline(entries: ([now] + midnights).map { Entry(date: $0, snapshot: snapshot) }, policy: .atEnd))
    }
}

struct NextUpView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry

    private var ahead: [WidgetSnapshot.Due] { entry.snapshot?.ahead(entry.date) ?? [] }

    var body: some View {
        switch family {
        case .accessoryInline: inline
        case .accessoryCircular: circular.paper(Color.clear)
        case .accessoryRectangular: rectangular.paper(Color.clear)
        case .systemMedium: medium.paper(Ink.card)
        default: small.paper(Ink.card)
        }
    }

    // MARK: Home Screen

    @ViewBuilder private var small: some View {
        if let next = ahead.first { NextCard(item: next, now: entry.date, sample: isSample) } else { Quiet(ready: entry.snapshot != nil) }
    }

    @ViewBuilder private var medium: some View {
        if let next = ahead.first {
            HStack(spacing: 16) {
                NextCard(item: next, now: entry.date, sample: isSample)
                Rectangle().fill(Ink.line).frame(width: 1)
                VStack(alignment: .leading, spacing: 9) {
                    Text("After that").font(.caption.weight(.medium)).foregroundStyle(Ink.soft)
                    ForEach(ahead.dropFirst().prefix(3)) { Row(item: $0, now: entry.date) }
                    if ahead.count == 1 { Text("Nothing else coming up.").font(.footnote).foregroundStyle(Ink.soft) }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            Quiet(ready: entry.snapshot != nil)
        }
    }

    private var isSample: Bool { entry.snapshot?.sample ?? false }

    // MARK: Lock Screen

    @ViewBuilder private var inline: some View {
        if let next = ahead.first {
            Text("\(next.title), \(WidgetSnapshot.dayName(next.date, entry.date))")
        } else {
            Text("Nothing due")
        }
    }

    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            if let next = ahead.first, let days = WidgetSnapshot.days(next.date, entry.date) {
                VStack(spacing: -2) {
                    Text(days == 0 ? "Due" : "\(days)").font(.system(size: days == 0 ? 17 : 24, weight: .bold, design: .serif)).widgetAccentable()
                    Text(days == 0 ? "today" : days == 1 ? "day" : "days").font(.system(size: 11, weight: .medium))
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(next.title), due \(WidgetSnapshot.dayName(next.date, entry.date))")
            } else {
                Image(systemName: "checkmark").font(.title3.weight(.semibold)).accessibilityLabel("Nothing due")
            }
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let next = ahead.first {
                Text(WidgetSnapshot.dayName(next.date, entry.date)).font(.caption.weight(.semibold)).widgetAccentable()
                Text(next.title).font(.headline).lineLimit(1)
                Text(next.short).font(.caption).privacySensitive()
            } else {
                Text(entry.snapshot == nil ? "Open GradePace" : "All clear").font(.headline)
                Text(entry.snapshot == nil ? "to fill this in" : "Nothing due").font(.caption)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The next thing due, and the grade that class needs.
private struct NextCard: View {
    let item: WidgetSnapshot.Due
    let now: Date
    let sample: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                Circle().fill(Ink.course(item.hue)).frame(width: 8, height: 8)
                Text(WidgetSnapshot.dayName(item.date, now)).font(.caption.weight(.semibold)).foregroundStyle(Ink.soft)
            }
            Text(item.title)
                .font(.system(size: 16, weight: .semibold)).foregroundStyle(Ink.ink)
                .lineLimit(2).padding(.top, 5)
            Text(sample ? "Sample class" : item.course).font(.caption).foregroundStyle(Ink.soft).lineLimit(1).padding(.top, 1)
            Spacer(minLength: 4)
            Text(item.need)
                .font(.system(size: 32, weight: .bold, design: .serif)).foregroundStyle(Ink.tone(item.tone))
                .lineLimit(1).minimumScaleFactor(0.6).widgetAccentable().privacySensitive()
            Text(item.label).font(.system(size: 11, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

private struct Row: View {
    let item: WidgetSnapshot.Due
    let now: Date

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Capsule().fill(Ink.course(item.hue)).frame(width: 3, height: 28)
            VStack(alignment: .leading, spacing: 1) {
                Text(item.title).font(.system(size: 13, weight: .semibold)).foregroundStyle(Ink.ink).lineLimit(1)
                HStack(spacing: 5) {
                    Text(WidgetSnapshot.shortDay(item.date, now)).fontWeight(.semibold).fixedSize()
                    Text(item.course)
                }
                .font(.system(size: 11)).foregroundStyle(Ink.soft).lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Nothing due, or GradePace hasn't been opened yet.
private struct Quiet: View {
    let ready: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(ready ? "All clear" : "GradePace")
                .font(.system(size: 24, weight: .bold, design: .serif)).foregroundStyle(Ink.ink)
            Text(ready ? "Nothing due coming up." : "Open the app once to see what's due next here.")
                .font(.footnote).foregroundStyle(Ink.soft)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// MARK: Colors

/// The tokens from src/app/globals.css, light and dark.
private enum Ink {
    static let card = pair(0xFBF7EC, 0x123247)
    static let ink = pair(0x0F2E40, 0xF5EEDD)
    static let soft = pair(0x33586D, 0xB7CFDD)
    static let line = pair(0xD8CFBA, 0x24506A)

    static func tone(_ name: String) -> Color {
        switch name {
        case "warn": return pair(0x7F5E00, 0xECD06E)
        case "bad": return pair(0xB12F27, 0xFF8F84)
        default: return pair(0x17704A, 0x6FD3A0)
        }
    }

    /// A class color: a little deeper on the light card, brighter on the dark one.
    static func course(_ hue: Double) -> Color {
        let h = (hue.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360) / 360
        return Color(UIColor {
            UIColor(hue: h, saturation: $0.userInterfaceStyle == .dark ? 0.55 : 0.75, brightness: $0.userInterfaceStyle == .dark ? 0.95 : 0.72, alpha: 1)
        })
    }

    private static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { rgb($0.userInterfaceStyle == .dark ? dark : light) })
    }

    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}

private extension View {
    /// The widget's background: iOS 17 wants it declared, so StandBy and tinted icons can drop it.
    @ViewBuilder func paper(_ color: Color) -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(color, for: .widget)
        } else if color == .clear {
            self
        } else {
            padding(16).background(color)
        }
    }
}

extension WidgetSnapshot {
    /// Shown in the widget gallery before there's anything real.
    static func example(_ now: Date) -> WidgetSnapshot {
        func day(_ n: Int) -> String {
            let p = Calendar.current.dateComponents([.year, .month, .day], from: now.addingTimeInterval(Double(n) * 86_400))
            return String(format: "%04d-%02d-%02d", p.year ?? 2026, p.month ?? 1, p.day ?? 1)
        }
        func item(_ id: String, _ title: String, _ course: String, _ hue: Double, _ n: Int) -> Due {
            Due(id: id, title: title, course: course, hue: hue, date: day(n), need: "91.3%", label: "needed on what's left", short: "Need 91.3%", tone: "warn")
        }
        return WidgetSnapshot(due: [
            item("1", "Unit 4 test", "Algebra II", 262, 1), item("2", "Essay draft", "English 10", 44, 3),
            item("3", "Lab report", "Chemistry", 201, 5), item("4", "Map quiz", "World History", 152, 6)
        ], sample: false)
    }
}
