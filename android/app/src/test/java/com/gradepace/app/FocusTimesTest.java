package com.gradepace.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import org.junit.Test;

/** The same cases as ios/App/Tests/FocusRulesTests.swift. December 21, 2026 is a Monday. */
public class FocusTimesTest {

    private static final ZoneId HERE = ZoneId.of("America/New_York");
    private static final Map<String, Long> NONE = Collections.emptyMap();
    private static final FocusTimes.Item NIGHTS = item("n", 19 * 60, 21 * 60, 0, 1, 2, 3, 4);
    private static final List<FocusTimes.Item> SCHOOL_NIGHTS = Collections.singletonList(NIGHTS);

    private static FocusTimes.Item item(String id, int start, int end, Integer... days) {
        return new FocusTimes.Item(id, new HashSet<>(Arrays.asList(days)), start, end);
    }

    private static long at(String when) {
        return LocalDateTime.parse(when).atZone(HERE).toInstant().toEpochMilli();
    }

    private static FocusTimes.Open open(String when) {
        return FocusTimes.open(SCHOOL_NIGHTS, NONE, at(when), HERE);
    }

    @Test
    public void opensOnTimeAndClosesOnTime() {
        assertNull(open("2026-12-21T18:59:59"));
        assertEquals(at("2026-12-21T21:00"), open("2026-12-21T19:00").endsAt);
        assertEquals("n", open("2026-12-21T20:59:59").item.id);
        assertNull(open("2026-12-21T21:00"));
    }

    @Test
    public void onlyOnItsDays() {
        assertNull("Friday", open("2026-12-25T19:30"));
        assertEquals("Sunday", at("2026-12-27T21:00"), open("2026-12-27T19:30").endsAt);
    }

    @Test
    public void theNextStart() {
        assertEquals(at("2026-12-21T19:00"), FocusTimes.next(SCHOOL_NIGHTS, at("2026-12-21T08:00"), HERE));
        assertEquals("already open", at("2026-12-22T19:00"), FocusTimes.next(SCHOOL_NIGHTS, at("2026-12-21T19:00"), HERE));
        assertEquals("over the weekend", at("2026-12-27T19:00"), FocusTimes.next(SCHOOL_NIGHTS, at("2026-12-24T19:30"), HERE));
        List<FocusTimes.Item> onceAWeek = Collections.singletonList(item("m", 60, 120, 1));
        assertEquals("a week away", at("2026-12-28T01:00"), FocusTimes.next(onceAWeek, at("2026-12-21T01:00"), HERE));
        assertEquals("the soonest of two", at("2026-12-21T19:00"), FocusTimes.next(Arrays.asList(onceAWeek.get(0), NIGHTS), at("2026-12-21T03:00"), HERE));
        assertEquals(-1, FocusTimes.next(Collections.emptyList(), at("2026-12-21T01:00"), HERE));
        assertEquals("never open", -1, FocusTimes.next(Collections.singletonList(item("x", 600, 600, 1)), at("2026-12-21T01:00"), HERE));
    }

    @Test
    public void aSessionInsideTheWindowTakesItsPlaceForTheNight() {
        long now = at("2026-12-21T19:10");
        Map<String, Long> handled = FocusTimes.handle(SCHOOL_NIGHTS, NONE, now, HERE);
        assertEquals(Collections.singletonMap("n", at("2026-12-21T21:00")), handled);
        assertNull("ended early stays ended", FocusTimes.open(SCHOOL_NIGHTS, handled, at("2026-12-21T20:00"), HERE));
        assertEquals("back the next night", at("2026-12-22T21:00"), FocusTimes.open(SCHOOL_NIGHTS, handled, at("2026-12-22T19:00"), HERE).endsAt);
        assertTrue("forgotten once over", FocusTimes.handle(SCHOOL_NIGHTS, handled, at("2026-12-22T09:00"), HERE).isEmpty());
    }

    @Test
    public void aSessionFromBeforeTheWindowDoesNot() {
        assertTrue(FocusTimes.handle(SCHOOL_NIGHTS, new HashMap<>(), at("2026-12-21T18:45"), HERE).isEmpty());
        assertEquals(at("2026-12-21T21:00"), open("2026-12-21T19:30").endsAt);
    }

    @Test
    public void theNightsTheClocksChange() {
        List<FocusTimes.Item> early = Collections.singletonList(item("e", 60, 240, 0));
        assertEquals(at("2027-03-14T01:00"), FocusTimes.next(early, at("2027-03-13T12:00"), HERE));
        assertEquals("an hour shorter", 2 * 3_600_000L, FocusTimes.open(early, NONE, at("2027-03-14T01:00"), HERE).endsAt - at("2027-03-14T01:00"));
        assertEquals("evenings keep their time", at("2027-03-14T19:00"), FocusTimes.next(SCHOOL_NIGHTS, at("2027-03-14T00:30"), HERE));
    }
}
