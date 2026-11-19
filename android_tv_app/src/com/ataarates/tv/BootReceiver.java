package com.ataarates.tv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/**
 * BootReceiver: Handles automatic launching of the ATAA Rates Display Board
 * when Android TV / Hisense TV boots up or powers on from wall/reboot.
 */
public class BootReceiver extends BroadcastReceiver {
    private static final String TAG = "AtaaBootReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Log.i(TAG, "Received TV broadcast action on boot: " + action);

        // Start background wake service immediately with boot flag
        try {
            Intent serviceIntent = new Intent(context, TvWakeService.class);
            serviceIntent.putExtra("from_boot", true);
            if (Build.VERSION.SDK_INT >= 26) {
                try {
                    java.lang.reflect.Method m = Context.class.getMethod("startForegroundService", Intent.class);
                    m.invoke(context, serviceIntent);
                } catch (Exception ex) {
                    context.startService(serviceIntent);
                }
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception e) {
            Log.w(TAG, "Could not start TvWakeService from BootReceiver: " + e.getMessage());
        }

        // Launch MainActivity directly if overlay / background launch permission allows
        try {
            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                                | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                                | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            context.startActivity(launchIntent);
            Log.i(TAG, "Successfully triggered MainActivity on TV boot");
        } catch (Exception e) {
            Log.e(TAG, "Could not start MainActivity on boot: " + e.getMessage(), e);
        }
    }
}
