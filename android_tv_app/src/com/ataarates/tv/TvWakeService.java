package com.ataarates.tv;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

/**
 * TvWakeService: Persistent background service that ensures the ATAA Rates Display Board
 * automatically launches whenever the Android TV / Hisense TV is powered on, woke up,
 * or unblanked from sleep/standby mode.
 */
public class TvWakeService extends Service {
    private static final String TAG = "AtaaTvWakeService";
    private static final String CHANNEL_ID = "ataa_tv_service_channel";
    private static final int NOTIF_ID = 8844;

    private PowerManager.WakeLock mPartialWakeLock;
    private BroadcastReceiver mScreenWakeReceiver;
    private boolean mIsReceiverRegistered = false;

    @Override
    public void onCreate() {
        super.onCreate();
        Log.i(TAG, "TvWakeService onCreate: Initializing screen-wake listeners");

        // 1. Acquire partial wake lock to keep background service alive in standby
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                mPartialWakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "AtaaRates:TvWakeServiceLock"
                );
                mPartialWakeLock.acquire();
            }
        } catch (Exception e) {
            Log.w(TAG, "Could not acquire partial WakeLock: " + e.getMessage());
        }

        // 2. Setup Foreground Notification for persistence
        setupForegroundNotification();

        // 3. Register dynamic broadcast receiver for Screen On & User Present (TV waking up from remote)
        registerScreenReceiver();
    }

    private void setupForegroundNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null) {
                try {
                    Class<?> channelClass = Class.forName("android.app.NotificationChannel");
                    java.lang.reflect.Constructor<?> constructor = channelClass.getConstructor(String.class, CharSequence.class, int.class);
                    Object channel = constructor.newInstance(CHANNEL_ID, "ATAA TV Auto-Start Service", 2 /* IMPORTANCE_LOW */);

                    java.lang.reflect.Method setDescription = channelClass.getMethod("setDescription", String.class);
                    setDescription.invoke(channel, "Keeps ATAA Rates running when TV powers on");

                    java.lang.reflect.Method setShowBadge = channelClass.getMethod("setShowBadge", boolean.class);
                    setShowBadge.invoke(channel, false);

                    java.lang.reflect.Method createChannel = nm.getClass().getMethod("createNotificationChannel", channelClass);
                    createChannel.invoke(nm, channel);
                } catch (Exception ce) {
                    Log.w(TAG, "NotificationChannel reflection warning: " + ce.getMessage());
                }
            }

            Intent launchIntent = new Intent(this, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);

            PendingIntent pendingIntent;
            if (Build.VERSION.SDK_INT >= 23) {
                pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, 
                        PendingIntent.FLAG_UPDATE_CURRENT | 0x04000000 /* FLAG_IMMUTABLE */);
            } else {
                pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, PendingIntent.FLAG_UPDATE_CURRENT);
            }

            Notification.Builder builder = new Notification.Builder(this);
            if (Build.VERSION.SDK_INT >= 26) {
                try {
                    java.lang.reflect.Method setChannelId = builder.getClass().getMethod("setChannelId", String.class);
                    setChannelId.invoke(builder, CHANNEL_ID);
                } catch (Exception ignored) {}
            }

            builder.setContentTitle("شركة عطاء الغري للصرافة")
                   .setContentText("شاشة عرض أسعار الصرف نشطة وتعمل تلقائياً")
                   .setSmallIcon(R.drawable.icon)
                   .setContentIntent(pendingIntent)
                   .setOngoing(true);

            startForeground(NOTIF_ID, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Foreground notification warning: " + e.getMessage());
        }
    }

    private void registerScreenReceiver() {
        if (mIsReceiverRegistered) return;

        mScreenWakeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String action = intent.getAction();
                Log.i(TAG, "TvWakeService received broadcast: " + action);

                if (Intent.ACTION_SCREEN_ON.equals(action)
                        || Intent.ACTION_USER_PRESENT.equals(action)
                        || Intent.ACTION_POWER_CONNECTED.equals(action)) {
                    // TV screen just powered on or woke up from standby!
                    wakeAndLaunchMainActivity(context);
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        filter.addAction(Intent.ACTION_POWER_CONNECTED);
        filter.addAction(Intent.ACTION_BOOT_COMPLETED);
        filter.setPriority(999);

        try {
            if (Build.VERSION.SDK_INT >= 33) {
                try {
                    java.lang.reflect.Method m = Context.class.getMethod("registerReceiver", BroadcastReceiver.class, IntentFilter.class, int.class);
                    m.invoke(this, mScreenWakeReceiver, filter, 0x00000002 /* RECEIVER_EXPORTED */);
                } catch (Exception rex) {
                    registerReceiver(mScreenWakeReceiver, filter);
                }
            } else {
                registerReceiver(mScreenWakeReceiver, filter);
            }
            mIsReceiverRegistered = true;
            Log.i(TAG, "Screen-wake receiver successfully registered");
        } catch (Exception e) {
            Log.e(TAG, "Failed to register screen receiver: " + e.getMessage(), e);
        }
    }

    private void wakeAndLaunchMainActivity(final Context context) {
        try {
            Log.i(TAG, "Auto-launching MainActivity on TV screen on / wake");
            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK 
                                | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT 
                                | Intent.FLAG_ACTIVITY_SINGLE_TOP 
                                | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);

            context.startActivity(launchIntent);
        } catch (Exception e) {
            Log.e(TAG, "Error launching MainActivity: " + e.getMessage(), e);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Keep service alive continuously
        registerScreenReceiver();
        if (intent != null && intent.getBooleanExtra("from_boot", false)) {
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                @Override
                public void run() {
                    wakeAndLaunchMainActivity(getApplicationContext());
                }
            }, 3500);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        Log.i(TAG, "TvWakeService onDestroy: Restarting to guarantee auto-start");
        if (mIsReceiverRegistered && mScreenWakeReceiver != null) {
            try {
                unregisterReceiver(mScreenWakeReceiver);
            } catch (Exception e) {}
            mIsReceiverRegistered = false;
        }

        if (mPartialWakeLock != null && mPartialWakeLock.isHeld()) {
            try {
                mPartialWakeLock.release();
            } catch (Exception e) {}
        }

        // Auto-restart service if killed
        try {
            Intent restartIntent = new Intent(getApplicationContext(), TvWakeService.class);
            startService(restartIntent);
        } catch (Exception e) {}
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
