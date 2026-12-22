package com.gradepace.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import org.junit.Test;

public class FocusRulesTest {

    private static final long MIN = 60_000L;
    private static final String TIKTOK = "com.zhiliaoapp.musically";

    private static FocusRules rules(String strictness, List<long[]> breaks) {
        return new FocusRules(55 * MIN, strictness, new HashSet<>(Arrays.asList(TIKTOK, "com.instagram.android")), breaks);
    }

    @Test
    public void blocksOnlyChosenAppsUntilTheEnd() {
        FocusRules r = rules(FocusRules.FIRM, Collections.emptyList());
        assertTrue(r.blocks(TIKTOK, 0));
        assertTrue(r.blocks(TIKTOK, 55 * MIN - 1));
        assertFalse(r.blocks(TIKTOK, 55 * MIN));
        assertFalse(r.blocks("com.google.android.calculator", 0));
        assertFalse(r.blocks(null, 0));
    }

    @Test
    public void pomodoroBreaksOpenEverything() {
        FocusRules r = rules(FocusRules.LOCKED, Collections.singletonList(new long[] { 25 * MIN, 30 * MIN }));
        assertTrue(r.blocks(TIKTOK, 25 * MIN - 1));
        assertFalse(r.blocks(TIKTOK, 25 * MIN));
        assertTrue(r.blocks(TIKTOK, 30 * MIN));
    }

    @Test
    public void aPassOpensOneAppForFiveMinutes() {
        FocusRules r = rules(FocusRules.GENTLE, Collections.emptyList());
        assertTrue(r.pass(TIKTOK, 10 * MIN));
        assertFalse(r.blocks(TIKTOK, 15 * MIN - 1));
        assertTrue(r.blocks("com.instagram.android", 11 * MIN));
        assertTrue(r.blocks(TIKTOK, 15 * MIN));
    }

    @Test
    public void lockedNeverGivesAPass() {
        FocusRules r = rules(FocusRules.LOCKED, Collections.emptyList());
        assertFalse(r.pass(TIKTOK, 0));
        assertTrue(r.blocks(TIKTOK, 1));
    }
}
