package com.termux.app;

import android.app.PendingIntent;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.app.Service;
import android.content.Intent;
import android.os.Bundle;
import android.os.IBinder;

/** Emulator-only protocol fixture. Never runs a shell or accesses Termux storage. */
public class RunCommandService extends Service {
    @Override public void onCreate() {
        super.onCreate();
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("fixture", "Fixture", NotificationManager.IMPORTANCE_LOW));
        Notification notification = new Notification.Builder(this, "fixture")
            .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Termux test fixture").build();
        startForeground(1, notification);
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String[] args = intent.getStringArrayExtra("com.termux.RUN_COMMAND_ARGUMENTS");
        boolean valid = "com.termux.RUN_COMMAND".equals(intent.getAction())
            && "/data/data/com.termux/files/usr/bin/bash".equals(intent.getStringExtra("com.termux.RUN_COMMAND_PATH"))
            && intent.getBooleanExtra("com.termux.RUN_COMMAND_BACKGROUND", false)
            && args != null && args.length == 2 && "-c".equals(args[0])
            && args[1].startsWith("# Fixed read-only probe.");
        PendingIntent callback = intent.getParcelableExtra("com.termux.RUN_COMMAND_PENDING_INTENT", PendingIntent.class);
        if (callback != null) {
            Bundle result = new Bundle();
            result.putInt("err", -1);
            result.putInt("exitCode", valid ? 0 : 1);
            result.putString("stdout", valid
                ? "installed=yes\nrevision=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nversion=1.0.0\nmanaged=running\nlistener=loopback\nprobe=ok\n"
                : "");
            try { callback.send(this, 0, new Intent().putExtra("result", result)); }
            catch (PendingIntent.CanceledException ignored) {}
        }
        stopSelf(startId);
        return START_NOT_STICKY;
    }
}
