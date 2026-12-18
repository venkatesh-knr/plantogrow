package com.plantogrow.app;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;

import androidx.core.app.ServiceCompat;

/**
 * Plays the alarm sound and vibration for "Loud" (about 30 seconds) and
 * "Alarm" (until stopped, at most 5 minutes) reminders. Using the phone's
 * alarm volume means it rings whether the screen is on or off.
 */
public class AlarmSoundService extends Service {

    static final String EXTRA_NOTIFICATION = "ptg_notification";
    private static final long LOUD_MS = 30_000L;
    private static final long ALARM_MS = 5L * 60L * 1000L;

    private static AlarmSoundService instance;
    private static Ringtone fallback;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Vibrator vibrator;
    private int currentId = -1;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        instance = this;
        int id = intent.getIntExtra(AlarmScheduler.EXTRA_ID, 1);
        String mode = intent.getStringExtra(AlarmScheduler.EXTRA_MODE);
        boolean alarm = AlarmScheduler.MODE_ALARM.equals(mode);
        Notification n;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            n = intent.getParcelableExtra(EXTRA_NOTIFICATION, Notification.class);
        } else {
            n = legacyNotification(intent);
        }
        if (n == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        // a new reminder replaces one that is still ringing
        if (currentId != -1 && currentId != id) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
        }
        releaseSound();
        currentId = id;

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
        try {
            ServiceCompat.startForeground(this, id, n, type);
        } catch (RuntimeException e) {
            // not allowed right now: show it as a normal notification and ring without the service
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            try {
                if (nm != null) nm.notify(id, n);
            } catch (SecurityException ignored) {
                // notifications not allowed
            }
            currentId = -1;
            playFallback(this, alarm);
            stopSelf();
            return START_NOT_STICKY;
        }

        play(alarm);
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(() -> finish(true), alarm ? ALARM_MS : LOUD_MS);
        return START_NOT_STICKY;
    }

    @SuppressWarnings("deprecation")
    private Notification legacyNotification(Intent intent) {
        return intent.getParcelableExtra(EXTRA_NOTIFICATION);
    }

    private void play(boolean loop) {
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
            player.setDataSource(this, AlarmScheduler.alarmSound());
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) {
            player = null;
            playFallback(this, loop);
        }
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(AlarmScheduler.VIBRATION, 0));
            } else {
                vibrateLegacy();
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void vibrateLegacy() {
        vibrator.vibrate(AlarmScheduler.VIBRATION, 0);
    }

    private void releaseSound() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
                // already stopped
            }
            player.release();
            player = null;
        }
        if (vibrator != null) vibrator.cancel();
        stopFallback();
    }

    /** keepNotification: after the time limit, leave the notification so it can still be seen */
    private void finish(boolean keepNotification) {
        handler.removeCallbacksAndMessages(null);
        releaseSound();
        ServiceCompat.stopForeground(this, keepNotification ? ServiceCompat.STOP_FOREGROUND_DETACH : ServiceCompat.STOP_FOREGROUND_REMOVE);
        currentId = -1;
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        releaseSound();
        if (instance == this) instance = null;
        super.onDestroy();
    }

    /** Stop the sound if this reminder (or any, when id is -1) is ringing */
    static void stopRinging(int id) {
        stopFallback();
        AlarmSoundService s = instance;
        if (s != null && (id == -1 || s.currentId == id || s.currentId == -1)) s.finish(false);
    }

    /** Used only if the phone refuses to start the service */
    static void playFallback(Context ctx, boolean loop) {
        try {
            stopFallback();
            fallback = RingtoneManager.getRingtone(ctx.getApplicationContext(), AlarmScheduler.alarmSound());
            if (fallback == null) return;
            fallback.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) fallback.setLooping(loop);
            fallback.play();
            new Handler(Looper.getMainLooper()).postDelayed(AlarmSoundService::stopFallback, loop ? ALARM_MS : LOUD_MS);
        } catch (Exception ignored) {
            // nothing more we can do
        }
    }

    private static void stopFallback() {
        if (fallback != null) {
            try {
                fallback.stop();
            } catch (Exception ignored) {
                // already stopped
            }
            fallback = null;
        }
    }
}
