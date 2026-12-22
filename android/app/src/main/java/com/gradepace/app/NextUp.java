package com.gradepace.app;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/** The days on the Home Screen widget. No Android in here, so it runs in plain tests (NextUpTest.java). */
final class NextUp {

    private NextUp() {}

    /** Days until "2026-12-24", or -1 when it has passed or can't be read. */
    static long daysUntil(String date, LocalDate today) {
        try {
            return Math.max(-1, ChronoUnit.DAYS.between(today, LocalDate.parse(date)));
        } catch (DateTimeParseException e) {
            return -1;
        }
    }

    /** "Today", "Tomorrow", "Thursday" within a week, then "Jan 4". */
    static String dayName(String date, LocalDate today) {
        return name(date, today, "Tomorrow", "EEEE");
    }

    /** The same in less space: "Tmrw", "Thu". */
    static String shortDay(String date, LocalDate today) {
        return name(date, today, "Tmrw", "EEE");
    }

    private static String name(String date, LocalDate today, String tomorrow, String weekday) {
        long left = daysUntil(date, today);
        if (left < 0) return "";
        if (left == 0) return "Today";
        if (left == 1) return tomorrow;
        return LocalDate.parse(date).format(DateTimeFormatter.ofPattern(left < 7 ? weekday : "MMM d", Locale.getDefault()));
    }
}
