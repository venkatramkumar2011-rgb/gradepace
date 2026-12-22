import CoreText
import SwiftUI
import UIKit
import WidgetKit

@main
struct GradePaceWidget: Widget {
    init() { Fonts.register() }

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NextUp", provider: Provider()) { NextUpView(entry: $0) }
            .configurationDisplayName("Next up")
            .description("What's due next, and the grade you need in that class.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
            // The arch grows close to the edges, so each size keeps its own margins.
            .contentMarginsDisabled()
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
    private var ready: Bool { entry.snapshot != nil }

    var body: some View {
        switch family {
        case .accessoryInline: inline
        case .accessoryCircular: circular.paper(Color.clear)
        case .accessoryRectangular: rectangular.paper(Color.clear)
        case .systemMedium: medium.paper(Ink.paper)
        default: small.paper(Ink.paper)
        }
    }

    // MARK: Home Screen

    @ViewBuilder private var small: some View {
        Group {
            if let next = ahead.first { NextCard(item: next, now: entry.date, sample: isSample) } else { Quiet(ready: ready) }
        }
        .padding(EdgeInsets(top: 2, leading: 10, bottom: 10, trailing: 10))
    }

    @ViewBuilder private var medium: some View {
        if let next = ahead.first {
            GeometryReader { box in
                HStack(spacing: 14) {
                    NextCard(item: next, now: entry.date, sample: isSample).frame(width: box.size.width * 0.47)
                    after.padding(.top, 9)
                }
            }
            .padding(EdgeInsets(top: 2, leading: 10, bottom: 10, trailing: 16))
        } else {
            HStack(spacing: 16) {
                ArchPicture(lit: ready ? 1 : 0, bloom: ready ? 1 : 0.24)
                QuietWords(ready: ready, size: 34)
            }
            .padding(EdgeInsets(top: 6, leading: 12, bottom: 6, trailing: 18))
        }
    }

    /// The next two, as plain rows with a line between them, like every list in the app.
    private var after: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("After that").font(.tanker(21)).foregroundStyle(Ink.ink)
            // A little closer together on smaller phones.
            ViewThatFits(in: .vertical) {
                rows(7)
                rows(3)
            }
            if ahead.count == 1 { Text("Nothing else coming up.").font(.geist(13)).foregroundStyle(Ink.soft) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func rows(_ gap: CGFloat) -> some View {
        VStack(spacing: 0) {
            ForEach(ahead.dropFirst().prefix(2)) { item in
                Rectangle().fill(Ink.line).frame(height: 1)
                Row(item: item, now: entry.date).padding(.vertical, gap)
            }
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

    /// The sun again: one ray for each day left, up to a week.
    private var circular: some View {
        ZStack {
            AccessoryWidgetBackground()
            if let next = ahead.first, let days = WidgetSnapshot.days(next.date, entry.date) {
                DayRays(left: days).widgetAccentable()
                VStack(spacing: -2) {
                    Text(days == 0 ? "Due" : "\(days)").font(.tanker(days == 0 ? 16 : 21)).minimumScaleFactor(0.6)
                    Text(days == 0 ? "today" : days == 1 ? "day" : "days").font(.geist(9, .semibold))
                }
                .lineLimit(1)
                .frame(maxWidth: 34)
                .offset(y: -1)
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
                Text(WidgetSnapshot.dayName(next.date, entry.date)).font(.tanker(17)).widgetAccentable()
                Text(next.title).font(.geist(15, .semibold)).lineLimit(1)
                Text(next.short).font(.geist(12.5)).privacySensitive()
            } else {
                Text(ready ? "All clear" : "Open GradePace").font(.tanker(19))
                Text(ready ? "Nothing due" : "to fill this in").font(.geist(12.5))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The next thing due under its arch, with the grade that class needs written on the sun.
private struct NextCard: View {
    @Environment(\.redactionReasons) private var redaction
    let item: WidgetSnapshot.Due
    let now: Date
    let sample: Bool

    /// On a locked phone the number is covered, so the picture can't give the grade away either.
    private var covered: Bool { redaction.contains(.privacy) }

    var body: some View {
        VStack(spacing: 4) {
            ArchPicture(lit: covered ? 0 : item.lit ?? 0, bloom: covered ? 0.8 : item.bloom ?? 0.8, number: item.need, tag: item.tag)
            VStack(spacing: 1) {
                // A long title drops a size and wraps, and the arch gives up a little room.
                ViewThatFits(in: .horizontal) {
                    Text(item.title).font(.geist(15, .semibold)).lineLimit(1)
                    Text(item.title).font(.geist(13, .semibold)).lineLimit(2).multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .foregroundStyle(Ink.ink)
                // A long class name gets the short day, so more of it fits.
                ViewThatFits(in: .horizontal) {
                    when(WidgetSnapshot.dayName(item.date, now))
                    when(WidgetSnapshot.shortDay(item.date, now))
                }
                .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
    }

    private func when(_ day: String) -> some View {
        HStack(spacing: 4) {
            Text(day).font(.geist(11.5, .semibold)).foregroundStyle(Ink.bloom).fixedSize()
            Text(sample ? "Sample class" : item.course).font(.geist(11.5)).foregroundStyle(Ink.soft)
        }
    }

    private var spoken: String {
        let what = "\(item.title), \(sample ? "sample class" : item.course), due \(WidgetSnapshot.dayName(item.date, now))"
        return covered ? what : "\(what). \(item.need) \(item.label)."
    }
}

private struct Row: View {
    let item: WidgetSnapshot.Due
    let now: Date

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                Text(item.title).font(.geist(14, .semibold)).foregroundStyle(Ink.ink)
                Text(item.course).font(.geist(12)).foregroundStyle(Ink.soft)
            }
            Spacer(minLength: 0)
            Text(WidgetSnapshot.shortDay(item.date, now)).font(.geist(12, .semibold)).foregroundStyle(Ink.bloom)
                .fixedSize().widgetAccentable()
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}

/// Nothing due: the sun fully out and the arch in full bloom. Before GradePace has been opened: first shoots.
private struct Quiet: View {
    let ready: Bool

    var body: some View {
        VStack(spacing: 4) {
            ArchPicture(lit: ready ? 1 : 0, bloom: ready ? 1 : 0.24)
            QuietWords(ready: ready, size: 21, centered: true)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct QuietWords: View {
    let ready: Bool
    let size: CGFloat
    var centered = false

    var body: some View {
        VStack(alignment: centered ? .center : .leading, spacing: 1) {
            Text(ready ? "All clear" : "GradePace").font(.tanker(size)).foregroundStyle(Ink.ink)
            Text(ready ? "Nothing due coming up" : centered ? "Open the app to start" : "Open the app once to see what's due next.")
                .font(.geist(centered ? 11.5 : 13)).foregroundStyle(Ink.soft)
                .lineLimit(centered ? 1 : 3)
        }
        .frame(maxWidth: centered ? nil : .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

// MARK: The picture

/// An arch looking out to sea, as in the app: each class's rays light up with its grade,
/// and the bougainvillea meets over the top at the goal. The paintings are made by
/// scripts/widget-art with the app's own scene engine, 200 by 172, and everything here is
/// measured in the same numbers.
private struct ArchPicture: View {
    @Environment(\.widgetRenderingMode) private var mode
    let lit: Double
    let bloom: Double
    var number: String?
    var tag: String?

    private static let size = CGSize(width: 200, height: 172)
    private static let hole = CGRect(x: 17, y: 20, width: 166, height: 145)
    private static let sun = CGPoint(x: 100, y: 101)
    private static let sunRadius: CGFloat = 46
    private static let horizon: CGFloat = 142

    var body: some View {
        GeometryReader { box in
            let k = box.size.width / Self.size.width
            ZStack(alignment: .topLeading) {
                // Tinted and clear Home Screens only keep shapes, so they get a drawing instead of the paintings.
                if mode == .fullColor { painted(k) } else { drawn(k) }
                if let flowers = WidgetSnapshot.flowers(bloom) {
                    Image("Flowers\(flowers)").resizable().tintable()
                }
                words(k)
            }
        }
        .aspectRatio(Self.size, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func painted(_ k: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            Canvas { g, _ in
                g.scaleBy(x: k, y: k)
                // The arch's frame, standing a little proud of the wall, and the sill the flowers grow from.
                var frame = Arch().path(in: CGRect(x: Self.hole.minX - 7, y: Self.hole.minY - 7, width: Self.hole.width + 14, height: Self.hole.height + 8))
                frame.addPath(Path(roundedRect: CGRect(x: 5, y: 163, width: 190, height: 8), cornerRadius: 2.5))
                g.drawLayer { layer in
                    layer.addFilter(.shadow(color: Ink.shadow, radius: 7 * k, x: 0, y: 3 * k))
                    layer.fill(frame, with: .linearGradient(Gradient(colors: [Ink.wall, Ink.wallLow]), startPoint: .zero, endPoint: CGPoint(x: 0, y: 172)))
                }
            }
            Group {
                Image("Sky").resizable()
                Image("Lit").resizable()
                    .mask(alignment: .topLeading) { Wedge(turn: Double(WidgetSnapshot.litRays(lit)) / Double(WidgetSnapshot.rays), center: Self.sun).scale(k, anchor: .topLeading) }
                // The thickness of the wall, lit from the left.
                Canvas { g, _ in
                    g.scaleBy(x: k, y: k)
                    var edge = Path(CGRect(origin: .zero, size: Self.size))
                    edge.addPath(Arch().path(in: CGRect(x: Self.hole.minX + 4.5, y: Self.hole.minY + 4.5, width: Self.hole.width, height: 200)))
                    g.fill(edge, with: .color(Ink.shade), style: FillStyle(eoFill: true))
                }
            }
            .clipShape(Arch(inside: Self.hole, of: Self.size))
        }
    }

    private func drawn(_ k: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            Canvas { g, _ in
                g.scaleBy(x: k, y: k)
                let hole = Arch().path(in: Self.hole)
                g.fill(hole, with: .color(.white.opacity(0.1)))
                g.stroke(hole, with: .color(.white.opacity(0.55)), lineWidth: 3)
                g.clip(to: hole)
                // The sea, as three bands of light on the water.
                for (y, height, light) in [(146.0, 5.0, 0.6), (153.5, 3.5, 0.42), (159.5, 2.5, 0.28)] {
                    g.fill(Path(CGRect(x: 0, y: y, width: 200, height: height)), with: .color(.white.opacity(light)))
                }
                g.clip(to: Path(CGRect(x: 0, y: 0, width: 200, height: Self.horizon)))
                g.fill(Path(ellipseIn: CGRect(x: Self.sun.x - Self.sunRadius, y: Self.sun.y - Self.sunRadius, width: Self.sunRadius * 2, height: Self.sunRadius * 2)), with: .color(.white.opacity(0.2)))
            }
            Canvas { g, _ in
                g.scaleBy(x: k, y: k)
                g.clip(to: Arch().path(in: Self.hole.insetBy(dx: 5, dy: 5)))
                g.clip(to: Path(CGRect(x: 0, y: 0, width: 200, height: Self.horizon)))
                let on = WidgetSnapshot.litRays(lit)
                for i in 0..<WidgetSnapshot.rays {
                    var ray = g
                    ray.translateBy(x: Self.sun.x, y: Self.sun.y)
                    ray.rotate(by: .degrees((Double(i) + 0.5) / Double(WidgetSnapshot.rays) * 360))
                    ray.fill(Path { p in
                        p.addLines([CGPoint(x: -2.1, y: -52), CGPoint(x: 2.1, y: -52), CGPoint(x: 5, y: -130), CGPoint(x: -5, y: -130)])
                    }, with: .color(.white.opacity(i < on ? 0.9 : 0.2)))
                }
            }
            .widgetAccentable()
        }
    }

    @ViewBuilder private func words(_ k: CGFloat) -> some View {
        if let number {
            VStack(spacing: -1) {
                Text(number).font(.tanker(37 * k)).minimumScaleFactor(0.5).privacySensitive()
                if let tag { Text(tag).font(.geist(max(9, 11.5 * k), .semibold)).minimumScaleFactor(0.8) }
            }
            .lineLimit(1)
            .foregroundStyle(mode == .fullColor ? Ink.onSun : Color.primary)
            .frame(width: Self.sunRadius * 1.72 * k, height: Self.sunRadius * 1.6 * k)
            .position(x: Self.sun.x * k, y: (Self.sun.y - 3) * k)
        }
    }
}

/// Straight sides under a half circle.
private struct Arch: Shape {
    /// Where it sits in a picture of a given size, or nil to fill the frame.
    var inside: CGRect?
    var of = CGSize(width: 1, height: 1)

    func path(in rect: CGRect) -> Path {
        var r = rect
        if let inside {
            let k = rect.width / of.width
            r = CGRect(x: rect.minX + inside.minX * k, y: rect.minY + inside.minY * k, width: inside.width * k, height: inside.height * k)
        }
        return Path { p in
            p.move(to: CGPoint(x: r.minX, y: r.maxY))
            p.addLine(to: CGPoint(x: r.minX, y: r.minY + r.width / 2))
            p.addArc(center: CGPoint(x: r.midX, y: r.minY + r.width / 2), radius: r.width / 2, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
            p.closeSubpath()
        }
    }
}

/// A slice of the picture, clockwise from straight up. `turn` is 0 to 1.
private struct Wedge: Shape {
    let turn: Double
    let center: CGPoint

    func path(in rect: CGRect) -> Path {
        if turn >= 1 { return Path(CGRect(x: 0, y: 0, width: 400, height: 400)) }
        return Path { p in
            guard turn > 0 else { return }
            p.move(to: center)
            p.addArc(center: center, radius: 400, startAngle: .degrees(-90), endAngle: .degrees(-90 + turn * 360), clockwise: false)
            p.closeSubpath()
        }
    }
}

/// Seven rays round the edge, one lit for each day left.
private struct DayRays: View {
    let left: Int

    var body: some View {
        Canvas { g, size in
            let r = min(size.width, size.height) / 2
            for i in 0..<7 {
                var ray = g
                ray.translateBy(x: size.width / 2, y: size.height / 2)
                ray.rotate(by: .degrees(Double(i) / 7 * 360))
                ray.fill(Path(roundedRect: CGRect(x: -2.2, y: 2 - r, width: 4.4, height: r * 0.17), cornerRadius: 1.2), with: .color(.white.opacity(i < left ? 1 : 0.28)))
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: Type and colors

/// The app's two typefaces, from the website's own files (src/fonts), unchanged: Tanker for
/// anything big (Indian Type Foundry, free on Fontshare) and Geist for the rest (SIL Open Font License).
private enum Fonts {
    private static let loaded: Void = {
        for name in ["Tanker-Regular", "Geist-Variable"] {
            guard let file = Bundle.main.url(forResource: name, withExtension: "woff2") else { continue }
            CTFontManagerRegisterFontsForURL(file as CFURL, .process, nil)
        }
    }()

    static func register() { _ = loaded }
}

private extension Font {
    enum GeistWeight: String { case medium = "Geist-Medium", semibold = "Geist-SemiBold" }

    static func tanker(_ size: CGFloat) -> Font {
        Fonts.register()
        return .custom("Tanker-Regular", fixedSize: size)
    }

    static func geist(_ size: CGFloat, _ weight: GeistWeight = .medium) -> Font {
        Fonts.register()
        return .custom(weight.rawValue, fixedSize: size)
    }
}

/// The tokens from src/app/globals.css and components/scene/palettes.ts, light and dark.
private enum Ink {
    static let paper = pair(0xF8EDD5, 0x111741)
    static let ink = pair(0x15110F, 0xFDF1DC)
    static let soft = pair(0x5F5447, 0xB9C0E8)
    static let bloom = pair(0xC00F66, 0xFF86B8)
    static let line = pair(0xE2D3B5, 0x333E86)
    static let wall = pair(0xFFFAF0, 0x27317C)
    static let wallLow = pair(0xFBECD6, 0x1C2563)
    static let shade = pair(0xCFCDF0, 0x141B4C)
    static let onSun = pair(0x15110F, 0x15110F)
    static let shadow = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.02, green: 0.03, blue: 0.16, alpha: 0.5) : UIColor(red: 0.47, green: 0.33, blue: 0.12, alpha: 0.25) })

    private static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { rgb($0.userInterfaceStyle == .dark ? dark : light) })
    }

    private static func rgb(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}

private extension Image {
    /// Keeps a painting's light and shade on a tinted Home Screen, instead of a flat silhouette.
    @ViewBuilder func tintable() -> some View {
        if #available(iOS 18.0, *) { widgetAccentedRenderingMode(.accentedDesaturated) } else { self }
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
            background(color)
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
            Due(id: id, title: title, course: course, hue: hue, date: day(n), need: "91.3%", label: "needed on what's left", short: "Need 91.3%", tone: "warn", tag: "needed", lit: 0.88, bloom: 0.75)
        }
        return WidgetSnapshot(due: [
            item("1", "Unit 4 test", "Algebra II", 262, 1), item("2", "Essay draft", "English 10", 44, 3),
            item("3", "Lab report", "Chemistry", 201, 5), item("4", "Map quiz", "World History", 152, 6)
        ], sample: false)
    }
}
