package com.gradepace.app;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * What a running focus session blocks, and when. Plain Java with no Android in it,
 * so it is unit-tested on its own (FocusRulesTest).
 */
final class FocusRules {

    static final String GENTLE = "gentle";
    static final String FIRM = "firm";
    static final String LOCKED = "locked";

    /** How long "use it anyway" opens one app for. */
    static final long PASS_MS = 5 * 60_000L;
    /** Firm: how long the button has to be held. */
    static final long HOLD_MS = 3_000L;

    final long endsAt;
    final String strictness;
    final Set<String> packages;
    /** Pomodoro breaks as {from, to}: everything is open during one. */
    final List<long[]> breaks;
    /** The repeating focus time that started this on its own, or null when the student did. */
    final String schedule;
    private final Map<String, Long> passes = new HashMap<>();

    FocusRules(long endsAt, String strictness, Set<String> packages, List<long[]> breaks) {
        this(endsAt, strictness, packages, breaks, null);
    }

    FocusRules(long endsAt, String strictness, Set<String> packages, List<long[]> breaks, String schedule) {
        this.endsAt = endsAt;
        this.strictness = strictness;
        this.packages = packages;
        this.breaks = breaks;
        this.schedule = schedule;
    }

    boolean over(long now) {
        return now >= endsAt;
    }

    boolean onBreak(long now) {
        for (long[] b : breaks) if (now >= b[0] && now < b[1]) return true;
        return false;
    }

    boolean blocks(String app, long now) {
        if (app == null || over(now) || onBreak(now) || !packages.contains(app)) return false;
        Long until = passes.get(app);
        return until == null || now >= until;
    }

    boolean canPass() {
        return !LOCKED.equals(strictness);
    }

    /** Lets one app through for a few minutes. Locked never does. */
    boolean pass(String app, long now) {
        if (!canPass()) return false;
        passes.put(app, now + PASS_MS);
        return true;
    }
}
