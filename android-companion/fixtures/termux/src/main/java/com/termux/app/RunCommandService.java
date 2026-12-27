package com.termux.app;

import android.app.*;
import android.content.Intent;
import android.app.Service;
import android.os.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Emulator-only simulation. No shell, production files, or real Termux access. */
public class RunCommandService extends Service {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ServerSocket socket;
    private boolean running;
    @Override public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel("fixture", "Fixture", NotificationManager.IMPORTANCE_LOW));
        startForeground(1, new Notification.Builder(this, "fixture")
            .setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Termux test fixture").build());
    }
    private String mode() {
        try (BufferedReader in = new BufferedReader(new FileReader(new File(getFilesDir(), "mode")))) {
            String value = in.readLine(); return value == null ? "" : value.trim();
        } catch (IOException ignored) { return ""; }
    }
    private void startWeb() throws IOException {
        if (running) return;
        socket = new ServerSocket();
        socket.setReuseAddress(true);
        socket.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 8080));
        running = true;
        ServerSocket server = socket;
        new Thread(() -> {
            while (!server.isClosed()) {
                try (Socket client = server.accept()) {
                    client.setSoTimeout(2000);
                    BufferedReader in = new BufferedReader(new InputStreamReader(client.getInputStream()));
                    String line = in.readLine();
                    boolean health = line != null && line.contains(" /api/health ");
                    String body = health ? "{\"status\":\"ok\"}" :
                        "<html><body><h1>OFFGRID fixture Command Center</h1><input type=file><a href='/next'>Next</a></body></html>";
                    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                    OutputStream out = client.getOutputStream();
                    out.write(("HTTP/1.1 200 OK\r\nContent-Type: " + (health ? "application/json" : "text/html") +
                        "\r\nContent-Length: " + bytes.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                    out.write(bytes); out.flush();
                } catch (IOException ignored) {}
            }
        }, "fixture-http").start();
    }
    private void stopWeb() {
        running = false;
        if (socket != null) try { socket.close(); } catch (IOException ignored) {}
        socket = null;
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String[] args = intent == null ? null : intent.getStringArrayExtra("com.termux.RUN_COMMAND_ARGUMENTS");
        PendingIntent callback = intent == null ? null : intent.getParcelableExtra("com.termux.RUN_COMMAND_PENDING_INTENT", PendingIntent.class);
        boolean valid = intent != null && "com.termux.RUN_COMMAND".equals(intent.getAction())
            && "/data/data/com.termux/files/usr/bin/bash".equals(intent.getStringExtra("com.termux.RUN_COMMAND_PATH"))
            && intent.getBooleanExtra("com.termux.RUN_COMMAND_BACKGROUND", false)
            && args != null && args.length >= 2 && "-c".equals(args[0])
            && (args[1].startsWith("# Fixed read-only probe.") || args[1].startsWith("# Fixed managed lifecycle adapter."));
        String mode = mode();
        if (callback == null || "missing".equals(mode)) return START_NOT_STICKY;
        Runnable respond = () -> {
            Bundle result = new Bundle();
            result.putInt("err", -1);
            int exit = valid ? 0 : 2;
            String stdout = "";
            if ("nonzero".equals(mode)) exit = 7;
            else if (valid && args[1].startsWith("# Fixed read-only probe.")) {
                stdout = "installed=yes\nrevision=3a9bd838cfa97c404f3c8becd44e483dbbc8450c\nversion=1.0.0\nmanaged="
                    + (running ? "running" : "stopped") + "\noperation=idle\ncontrol=verified\nlistener=unknown\nprobe=ok\n";
            } else if (valid && args.length == 4 && "offgrid-companion".equals(args[2])) {
                String action = args[3];
                try {
                    if ("failed-start".equals(mode) && "start".equals(action)) exit = 7;
                    else {
                        switch (action) {
                            case "start": startWeb(); break;
                            case "stop": stopWeb(); break;
                            case "restart": stopWeb(); startWeb(); break;
                            default: exit = 2;
                        }
                        stdout = "operation=" + action + "\nresult=completed\n";
                    }
                } catch (IOException e) { exit = 7; }
            } else exit = 2;
            result.putInt("exitCode", exit);
            result.putString("stdout", stdout);
            result.putString("stderr", exit == 0 ? "" : "fixture error");
            try { callback.send(this, 0, new Intent().putExtra("result", result)); }
            catch (PendingIntent.CanceledException ignored) {}
        };
        handler.postDelayed(respond, "delayed".equals(mode) ? 25000 : "slow".equals(mode) ? 3000 : 0);
        return START_NOT_STICKY;
    }
    @Override public void onDestroy() { handler.removeCallbacksAndMessages(null); stopWeb(); super.onDestroy(); }
}
