package com.gradepace.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Wakes GradePace while it's closed: when a focus time starts, and when something moved
 * its alarm (a restart, an update, a new clock or time zone, or the alarm setting turned
 * on). A session picks back up after a restart too, so turning the phone off isn't a way out.
 */
public class FocusWakeReceiver extends BroadcastReceiver {

    static final String FOCUS_TIME = "com.gradepace.app.FOCUS_TIME";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (FOCUS_TIME.equals(intent.getAction())) FocusRunner.focusTime(context);
        else FocusRunner.settle(context);
    }
}
