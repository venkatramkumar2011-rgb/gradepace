package com.gradepace.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.telecom.TelecomManager;
import java.util.HashSet;
import java.util.Set;

/** Which of the phone's apps a session covers. */
final class FocusApps {

    private FocusApps() {}

    static Intent launcher() {
        return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
    }

    /** The chosen apps, plus every game on the phone if `games`, less the ones that must always open. */
    static Set<String> toBlock(Context context, Set<String> chosen, boolean games) {
        Set<String> out = new HashSet<>(chosen);
        if (games) {
            for (ResolveInfo info : context.getPackageManager().queryIntentActivities(launcher(), 0)) {
                if (info.activityInfo.applicationInfo.category == ApplicationInfo.CATEGORY_GAME) out.add(info.activityInfo.packageName);
            }
        }
        out.removeAll(alwaysOpen(context));
        return out;
    }

    /** GradePace, the home screen, Settings and the phone app: never blocked, even in Locked. */
    static Set<String> alwaysOpen(Context context) {
        PackageManager pm = context.getPackageManager();
        Set<String> out = new HashSet<>();
        out.add(context.getPackageName());
        out.add("com.android.settings");
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo info : pm.queryIntentActivities(home, 0)) out.add(info.activityInfo.packageName);
        TelecomManager telecom = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
        if (telecom != null && telecom.getDefaultDialerPackage() != null) out.add(telecom.getDefaultDialerPackage());
        return out;
    }
}
