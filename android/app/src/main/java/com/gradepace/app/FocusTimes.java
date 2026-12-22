package com.gradepace.app;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Focus times that repeat every week and start on their own, with the app closed.
 * The Android half of FocusSchedule in ios/App/Shared/FocusRules.swift. Plain Java
 * with no Android in it, so it is unit-tested on its own (FocusTimesTest).
 */
final class FocusTimes {

    /** One repeating focus time. */
    static final class Item {

        final String id;
        /** 0 = Sunday ... 6 = Saturday. */
        final Set<Integer> days;
        /** Minutes after midnight; the end is later the same day. */
        final int start;
        final int end;

        Item(String id, Set<Integer> days, int start, int end) {
            this.id = id;
            this.days = days;
            this.start = start;
            this.end = end;
        }

        /** {from, to} on the day of `day`, or null when it doesn't run that day. */
        long[] window(ZonedDateTime day) {
            if (end <= start || !days.contains(day.getDayOfWeek().getValue() % 7)) return null;
            long from = at(day, start);
            long to = at(day, end);
            return to > from ? new long[] { from, to } : null;
        }

        /** By the clock on the wall, so a night when the clocks change still starts on time. */
        private static long at(ZonedDateTime day, int minutes) {
            ZonedDateTime midnight = day.truncatedTo(ChronoUnit.DAYS);
            return (minutes >= 24 * 60 ? midnight.plusDays(1) : midnight.withHour(minutes / 60).withMinute(minutes % 60)).toInstant().toEpochMilli();
        }
    }

    /** A focus time that is open right now. */
    static final class Open {

        final Item item;
        final long endsAt;

        Open(Item item, long endsAt) {
            this.item = item;
            this.endsAt = endsAt;
        }
    }

    private FocusTimes() {}

    /**
     * The focus time to run now, or null. `handled` holds windows that already had a
     * session (or were skipped), as id -> when that window ends.
     */
    static Open open(List<Item> items, Map<String, Long> handled, long now, ZoneId zone) {
        ZonedDateTime today = ZonedDateTime.ofInstant(Instant.ofEpochMilli(now), zone);
        for (Item item : items) {
            long[] w = item.window(today);
            if (w == null || now < w[0] || now >= w[1]) continue;
            Long done = handled.get(item.id);
            if (done == null || done <= now) return new Open(item, w[1]);
        }
        return null;
    }

    /**
     * `handled` with the windows open at `now` added, for a session started by hand: it takes
     * their place, so ending it early doesn't start them again. Windows that are over drop out.
     */
    static Map<String, Long> handle(List<Item> items, Map<String, Long> handled, long now, ZoneId zone) {
        Map<String, Long> out = new HashMap<>();
        for (Map.Entry<String, Long> e : handled.entrySet()) if (e.getValue() > now) out.put(e.getKey(), e.getValue());
        ZonedDateTime today = ZonedDateTime.ofInstant(Instant.ofEpochMilli(now), zone);
        for (Item item : items) {
            long[] w = item.window(today);
            if (w != null && now >= w[0] && now < w[1]) out.put(item.id, w[1]);
        }
        return out;
    }

    /** When the next focus time starts after `now`, looking a week ahead, or -1. */
    static long next(List<Item> items, long now, ZoneId zone) {
        ZonedDateTime today = ZonedDateTime.ofInstant(Instant.ofEpochMilli(now), zone);
        for (int i = 0; i < 8; i++) {
            long best = -1;
            for (Item item : items) {
                long[] w = item.window(today.plusDays(i));
                if (w != null && w[0] > now && (best < 0 || w[0] < best)) best = w[0];
            }
            if (best >= 0) return best;
        }
        return -1;
    }
}
