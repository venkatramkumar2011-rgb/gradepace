package com.gradepace.app;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/** The days and the picture on the Home Screen widget. No Android in here, so it runs in plain tests (NextUpTest.java). */
final class NextUp {

    /** How many rays the widget's sun has. The pictures are painted to match. */
    static final int RAYS = 40;

    private NextUp() {}

    /** Whole rays, so the light never stops halfway across one. `lit` is the grade so far, 0 to 1. */
    static int litRays(double lit) {
        return (int) Math.round(Math.min(1, Math.max(0, lit)) * RAYS);
    }

    /** Which flower picture to show, 1 to 6, or 0 for none. They only meet over the arch (6) at the goal. */
    static int flowers(double bloom) {
        if (!(bloom > 0)) return 0;
        if (bloom >= 1) return 6;
        double[] grown = { 0.36, 0.48, 0.6, 0.72 };
        int picture = 1;
        for (double at : grown) if (bloom >= at) picture++;
        return picture;
    }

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
