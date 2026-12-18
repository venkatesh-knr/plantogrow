package com.plantogrow.app;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * PlanToGrow alarms: ring until stopped, full screen over the lock screen.
 * Everything stays on the phone. Scheduled alarms are kept in private app
 * storage so they can be set again after the phone restarts.
 */
public final class AlarmScheduler {

    static final String CHANNEL_ALARM = "ptg_alarm";
    static final String CHANNEL_LOUD = "ptg_loud";

    static final String ACTION_FIRE = "com.plantogrow.app.ALARM_FIRE";
    static final String ACTION_STOP = "com.plantogrow.app.ALARM_STOP";
    static final String ACTION_SNOOZE = "com.plantogrow.app.ALARM_SNOOZE";

    static final String EXTRA_ID = "ptg_id";
    static final String EXTRA_TITLE = "ptg_title";
    static final String EXTRA_BODY = "ptg_body";
    static final String EXTRA_ROUTE = "ptg_route";

    static final long SNOOZE_MS = 10L * 60L * 1000L;
    private static final String PREFS = "ptg_alarms";
    private static final String KEY = "alarms";
    private static final long[] VIBRATION = new long[] {0, 800, 400, 800, 400, 800};

    private AlarmScheduler() {}

    private static Uri alarmSound() {
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        return uri;
    }

    /** "Alarm" (rings until stopped) and "Loud reminder" (alarm sound once) channels */
    static void createChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        NotificationChannel alarm = new NotificationChannel(CHANNEL_ALARM, "Alarms", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Rings until you stop it");
        alarm.setSound(alarmSound(), attrs);
        alarm.enableVibration(true);
        alarm.setVibrationPattern(VIBRATION);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alarm.setBypassDnd(true);
        nm.createNotificationChannel(alarm);

        NotificationChannel loud = new NotificationChannel(CHANNEL_LOUD, "Loud reminders", NotificationManager.IMPORTANCE_HIGH);
        loud.setDescription("Reminders with the alarm sound and long vibration");
        loud.setSound(alarmSound(), attrs);
        loud.enableVibration(true);
        loud.setVibrationPattern(VIBRATION);
        loud.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(loud);
    }

    private static int immutable() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }

    private static Intent receiverIntent(Context ctx, String action, int id, String title, String body, String route) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        i.setAction(action);
        i.putExtra(EXTRA_ID, id);
        i.putExtra(EXTRA_TITLE, title);
        i.putExtra(EXTRA_BODY, body);
        i.putExtra(EXTRA_ROUTE, route);
        return i;
    }

    private static PendingIntent firePendingIntent(Context ctx, int id, String title, String body, String route) {
        return PendingIntent.getBroadcast(ctx, id, receiverIntent(ctx, ACTION_FIRE, id, title, body, route),
            PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    private static PendingIntent screenPendingIntent(Context ctx, int id, String title, String body, String route) {
        Intent i = new Intent(ctx, AlarmActivity.class);
        i.putExtra(EXTRA_ID, id);
        i.putExtra(EXTRA_TITLE, title);
        i.putExtra(EXTRA_BODY, body);
        i.putExtra(EXTRA_ROUTE, route);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return PendingIntent.getActivity(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    // ---- storage -------------------------------------------------------------------------

    private static JSONArray load(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            return new JSONArray(p.getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static void save(Context ctx, JSONArray arr) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, arr.toString()).apply();
    }

    static void remove(Context ctx, int id) {
        JSONArray arr = load(ctx);
        JSONArray out = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && o.optInt("id") != id) out.put(o);
        }
        save(ctx, out);
    }

    // ---- scheduling ----------------------------------------------------------------------

    static void schedule(Context ctx, int id, long at, String title, String body, String route) {
        schedule(ctx, id, at, title, body, route, false);
    }

    /** keep = true: a snooze or test alarm, left alone when the app replaces its schedule */
    static void schedule(Context ctx, int id, long at, String title, String body, String route, boolean keep) {
        remove(ctx, id);
        JSONArray arr = load(ctx);
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("at", at);
            o.put("title", title);
            o.put("body", body);
            o.put("route", route);
            o.put("keep", keep);
            arr.put(o);
        } catch (JSONException ignored) {
            // the values above are plain strings and numbers
        }
        save(ctx, arr);
        setAlarm(ctx, id, at, title, body, route);
    }

    @SuppressLint("MissingPermission")
    private static void setAlarm(Context ctx, int id, long at, String title, String body, String route) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent fire = firePendingIntent(ctx, id, title, body, route);
        try {
            // shows the alarm icon in the status bar and is never delayed by battery saving
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, screenPendingIntent(ctx, id, title, body, route)), fire);
        } catch (SecurityException e) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, at, fire);
            }
        }
    }

    /** Cancel the app's regular alarms; snoozed and test alarms stay */
    static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        JSONArray arr = load(ctx);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            if (o.optBoolean("keep", false) && o.optLong("at") > now) {
                keep.put(o);
                continue;
            }
            if (am != null) am.cancel(firePendingIntent(ctx, o.optInt("id"), o.optString("title"), o.optString("body"), o.optString("route")));
        }
        save(ctx, keep);
    }

    /** After a restart: set every future alarm again */
    static void rescheduleAll(Context ctx) {
        createChannels(ctx);
        JSONArray arr = load(ctx);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null || o.optLong("at") <= now) continue;
            keep.put(o);
            setAlarm(ctx, o.optInt("id"), o.optLong("at"), o.optString("title"), o.optString("body"), o.optString("route"));
        }
        save(ctx, keep);
    }

    static int snoozeId(int id) {
        return (id + 7919) & 0x3fffffff;
    }

    // ---- ringing ---------------------------------------------------------------------------

    @SuppressLint("MissingPermission")
    static void ring(Context ctx, int id, String title, String body, String route) {
        createChannels(ctx);
        PendingIntent screen = screenPendingIntent(ctx, id, title, body, route);
        PendingIntent stop = PendingIntent.getBroadcast(ctx, id, receiverIntent(ctx, ACTION_STOP, id, title, body, route),
            PendingIntent.FLAG_UPDATE_CURRENT | immutable());
        PendingIntent snooze = PendingIntent.getBroadcast(ctx, id, receiverIntent(ctx, ACTION_SNOOZE, id, title, body, route),
            PendingIntent.FLAG_UPDATE_CURRENT | immutable());

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(0xFF0B7D63)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(alarmSound(), AudioManager.STREAM_ALARM)
            .setVibrate(VIBRATION)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(screen)
            .setFullScreenIntent(screen, true)
            .addAction(0, "Stop", stop)
            .addAction(0, "Snooze 10 min", snooze);
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until stopped

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(id, n);
        } catch (SecurityException ignored) {
            // notifications not allowed: nothing we can show
        }
    }

    static void stop(Context ctx, int id) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(id);
    }

    static void snooze(Context ctx, int id, String title, String body, String route) {
        stop(ctx, id);
        schedule(ctx, snoozeId(id), System.currentTimeMillis() + SNOOZE_MS, title, body, route, true);
    }
}
