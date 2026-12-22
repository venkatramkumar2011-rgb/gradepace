package com.gradepace.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/** Picks a session back up after a restart, so turning the phone off and on isn't a way out. */
public class FocusBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        if (FocusStore.load(context) == null) return;
        ContextCompat.startForegroundService(context, new Intent(context, FocusBlockService.class));
    }
}
