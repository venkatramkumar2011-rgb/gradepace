package com.gradepace.app;

import static org.junit.Assert.assertEquals;

import java.time.LocalDate;
import java.util.Locale;
import org.junit.Before;
import org.junit.Test;

public class NextUpTest {

    private static final LocalDate TUESDAY = LocalDate.of(2026, 12, 22);

    @Before
    public void english() {
        Locale.setDefault(Locale.US);
    }

    @Test
    public void namesTheDay() {
        assertEquals("Today", NextUp.dayName("2026-12-22", TUESDAY));
        assertEquals("Tomorrow", NextUp.dayName("2026-12-23", TUESDAY));
        assertEquals("Thursday", NextUp.dayName("2026-12-24", TUESDAY));
        assertEquals("Monday", NextUp.dayName("2026-12-28", TUESDAY));
        assertEquals("Dec 29", NextUp.dayName("2026-12-29", TUESDAY));
        assertEquals("Jan 4", NextUp.dayName("2027-01-04", TUESDAY));
    }

    @Test
    public void namesItShort() {
        assertEquals("Tmrw", NextUp.shortDay("2026-12-23", TUESDAY));
        assertEquals("Thu", NextUp.shortDay("2026-12-24", TUESDAY));
        assertEquals("Jan 4", NextUp.shortDay("2027-01-04", TUESDAY));
    }

    @Test
    public void rollsOverAndDropsPastWork() {
        assertEquals("Today", NextUp.dayName("2026-12-23", TUESDAY.plusDays(1)));
        assertEquals(-1, NextUp.daysUntil("2026-12-21", TUESDAY));
        assertEquals(-1, NextUp.daysUntil("soon", TUESDAY));
        assertEquals("", NextUp.dayName("", TUESDAY));
    }

    /** The same answers as WidgetSnapshot.swift. */
    @Test
    public void picksThePicture() {
        assertEquals(0, NextUp.litRays(-1));
        assertEquals(35, NextUp.litRays(0.88));
        assertEquals(40, NextUp.litRays(1.2));
        assertEquals(0, NextUp.flowers(0));
        assertEquals(1, NextUp.flowers(0.1));
        assertEquals(1, NextUp.flowers(0.24));
        assertEquals(2, NextUp.flowers(0.36));
        assertEquals(5, NextUp.flowers(0.99));
        assertEquals(6, NextUp.flowers(1));
    }
}
