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
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * PlanToGrow reminders, all scheduled on the phone itself (nothing is sent anywhere).
 *
 * Three levels:
 *  - notify: a normal notification with sound, Done and Snooze buttons
 *  - loud:   alarm sound and vibration for about 30 seconds, Done and Snooze buttons
 *  - alarm:  rings until stopped (max 5 minutes), full screen over the lock screen
 *
 * Loud and alarm play their sound from AlarmSoundService, so they ring whether
 * the screen is on or off, and even if the phone hides heads-up notifications.
 */
public final class AlarmScheduler {

    static final String CHANNEL_NOTIFY = "reminders";
    static final String CHANNEL_LOUD = "ptg_loud_v2";
    static final String CHANNEL_ALARM = "ptg_alarm_v2";

    static final String ACTION_FIRE = "com.plantogrow.app.ALARM_FIRE";
    static final String ACTION_STOP = "com.plantogrow.app.ALARM_STOP";
    static final String ACTION_SNOOZE = "com.plantogrow.app.ALARM_SNOOZE";
    static final String ACTION_DONE = "com.plantogrow.app.ALARM_DONE";

    static final String EXTRA_ID = "ptg_id";
    static final String EXTRA_TITLE = "ptg_title";
    static final String EXTRA_BODY = "ptg_body";
    static final String EXTRA_ROUTE = "ptg_route";
    static final String EXTRA_MODE = "ptg_mode";
    static final String EXTRA_ITEM = "ptg_item";
    static final String EXTRA_AT = "ptg_at";

    static final String MODE_NOTIFY = "notify";
    static final String MODE_LOUD = "loud";
    static final String MODE_QUIET = "quiet";
    static final String CHANNEL_QUIET = "ptg_quiet";
    static final String MODE_ALARM = "alarm";

    static final long SNOOZE_MS = 10L * 60L * 1000L;
    static final long[] VIBRATION = new long[] {0, 800, 400, 800, 400, 800};

    private static final String PREFS = "ptg_alarms";
    private static final String KEY = "alarms";
    private static final String KEY_DONE = "done";
    private static final String KEY_LOG = "log";

    private AlarmScheduler() {}

    static Uri alarmSound() {
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        return uri;
    }

    static void createChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;

        // Normal reminders: default notification sound (no-op if it already exists)
        NotificationChannel notify = new NotificationChannel(CHANNEL_NOTIFY, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        notify.setDescription("Plan my day, evening review, items and habits");
        notify.enableVibration(true);
        notify.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(notify);

        // Bedtime: no sound, no vibration
        NotificationChannel quiet = new NotificationChannel(CHANNEL_QUIET, "Bedtime", NotificationManager.IMPORTANCE_DEFAULT);
        quiet.setDescription("Clear your mind before sleep, without sound");
        quiet.setSound(null, null);
        quiet.enableVibration(false);
        nm.createNotificationChannel(quiet);

        // Loud and alarm: silent channels, the sound comes from AlarmSoundService
        NotificationChannel loud = new NotificationChannel(CHANNEL_LOUD, "Loud reminders", NotificationManager.IMPORTANCE_HIGH);
        loud.setDescription("Alarm sound and vibration for about 30 seconds");
        loud.setSound(null, null);
        loud.enableVibration(false);
        loud.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(loud);

        NotificationChannel alarm = new NotificationChannel(CHANNEL_ALARM, "Alarms", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Rings until you stop it");
        alarm.setSound(null, null);
        alarm.enableVibration(false);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alarm);

        // channels from the first alarm build (their sound depended on the phone's notification settings)
        nm.deleteNotificationChannel("ptg_alarm");
        nm.deleteNotificationChannel("ptg_loud");
    }

    private static int immutable() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }

    private static Intent withExtras(Intent i, int id, String title, String body, String route, String mode, String itemId) {
        i.putExtra(EXTRA_ID, id);
        i.putExtra(EXTRA_TITLE, title);
        i.putExtra(EXTRA_BODY, body);
        i.putExtra(EXTRA_ROUTE, route);
        i.putExtra(EXTRA_MODE, mode);
        if (itemId != null && !itemId.isEmpty()) i.putExtra(EXTRA_ITEM, itemId);
        return i;
    }

    private static PendingIntent broadcast(Context ctx, String action, int id, String title, String body, String route, String mode, String itemId) {
        return broadcast(ctx, action, id, title, body, route, mode, itemId, 0L);
    }

    private static PendingIntent broadcast(Context ctx, String action, int id, String title, String body, String route, String mode, String itemId, long at) {
        Intent i = withExtras(new Intent(ctx, AlarmReceiver.class), id, title, body, route, mode, itemId);
        i.setAction(action);
        if (at > 0) i.putExtra(EXTRA_AT, at);
        return PendingIntent.getBroadcast(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    /** Full-screen alarm page */
    private static PendingIntent screenIntent(Context ctx, int id, String title, String body, String route, String mode, String itemId) {
        Intent i = withExtras(new Intent(ctx, AlarmActivity.class), id, title, body, route, mode, itemId);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return PendingIntent.getActivity(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    /** Opens PlanToGrow on the right screen (and silences the reminder) */
    private static PendingIntent openAppIntent(Context ctx, int id, String route) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.putExtra(EXTRA_ROUTE, route);
        i.putExtra(EXTRA_ID, id);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    // ---- storage -------------------------------------------------------------------------

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray load(Context ctx, String key) {
        try {
            return new JSONArray(prefs(ctx).getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static void save(Context ctx, String key, JSONArray arr) {
        prefs(ctx).edit().putString(key, arr.toString()).apply();
    }

    static void remove(Context ctx, int id) {
        JSONArray arr = load(ctx, KEY);
        JSONArray out = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && o.optInt("id") != id) out.put(o);
        }
        save(ctx, KEY, out);
    }

    /** [count, next time in ms or 0] of future reminders */
    static long[] status(Context ctx) {
        JSONArray arr = load(ctx, KEY);
        long now = System.currentTimeMillis();
        long next = 0;
        int count = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at");
            if (at <= now) continue;
            count++;
            if (next == 0 || at < next) next = at;
        }
        return new long[] {count, next};
    }

    /** Item ids marked Done from a notification, since the app last asked */
    static JSONArray takeDone(Context ctx) {
        JSONArray done = load(ctx, KEY_DONE);
        save(ctx, KEY_DONE, new JSONArray());
        return done;
    }

    // ---- scheduling ----------------------------------------------------------------------

    /** keep = true: a snooze or test, left alone when the app replaces its schedule */
    static void schedule(Context ctx, int id, long at, String title, String body, String route, String mode, String itemId, boolean keep) {
        remove(ctx, id);
        JSONArray arr = load(ctx, KEY);
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("at", at);
            o.put("title", title);
            o.put("body", body);
            o.put("route", route);
            o.put("mode", mode);
            o.put("item", itemId == null ? "" : itemId);
            o.put("keep", keep);
            arr.put(o);
        } catch (JSONException ignored) {
            // plain strings and numbers
        }
        save(ctx, KEY, arr);
        setAlarm(ctx, id, at, title, body, route, mode, itemId);
    }

    @SuppressLint("MissingPermission")
    private static void setAlarm(Context ctx, int id, long at, String title, String body, String route, String mode, String itemId) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent fire = broadcast(ctx, ACTION_FIRE, id, title, body, route, mode, itemId, at);
        try {
            // alarm-clock timing for every level: never delayed or batched by battery saving
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, openAppIntent(ctx, id, route)), fire);
        } catch (SecurityException e) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, at, fire);
            }
        }
    }

    private static boolean same(JSONObject a, JSONObject b) {
        return a.optLong("at") == b.optLong("at")
            && a.optString("title").equals(b.optString("title"))
            && a.optString("body").equals(b.optString("body"))
            && a.optString("route").equals(b.optString("route"))
            && a.optString("mode").equals(b.optString("mode"))
            && a.optString("item").equals(b.optString("item"));
    }

    /**
     * Make the phone's schedule match the app's list, touching only what changed.
     * A reminder that is about to ring is never cancelled and set again, so none are lost
     * while the app is open. Snoozed and test reminders stay.
     */
    static void replaceAll(Context ctx, JSONArray wanted) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        long now = System.currentTimeMillis();
        java.util.HashMap<Integer, JSONObject> next = new java.util.HashMap<>();
        for (int i = 0; i < wanted.length(); i++) {
            JSONObject o = wanted.optJSONObject(i);
            if (o == null) continue;
            JSONObject n = new JSONObject();
            try {
                n.put("id", o.optInt("id"));
                n.put("at", o.optLong("at"));
                n.put("title", o.optString("title", "PlanToGrow"));
                n.put("body", o.optString("body", ""));
                n.put("route", o.optString("route", "#/"));
                n.put("mode", o.optString("mode", MODE_NOTIFY));
                n.put("item", o.optString("itemId", ""));
                n.put("keep", false);
            } catch (JSONException ignored) {
                continue;
            }
            next.put(n.optInt("id"), n);
        }
        JSONArray old = load(ctx, KEY);
        JSONArray result = new JSONArray();
        java.util.HashSet<Integer> unchanged = new java.util.HashSet<>();
        for (int i = 0; i < old.length(); i++) {
            JSONObject o = old.optJSONObject(i);
            if (o == null || o.optLong("at") <= now) continue;
            int id = o.optInt("id");
            if (o.optBoolean("keep", false)) {
                result.put(o);
                next.remove(id);
                continue;
            }
            JSONObject n = next.get(id);
            if (n != null && same(o, n)) {
                unchanged.add(id);
                result.put(o);
                continue;
            }
            if (am != null) {
                am.cancel(broadcast(ctx, ACTION_FIRE, id, o.optString("title"), o.optString("body"),
                    o.optString("route"), o.optString("mode", MODE_ALARM), o.optString("item")));
            }
        }
        for (JSONObject n : next.values()) {
            if (unchanged.contains(n.optInt("id")) || n.optLong("at") <= now) continue;
            result.put(n);
            setAlarm(ctx, n.optInt("id"), n.optLong("at"), n.optString("title"), n.optString("body"),
                n.optString("route"), n.optString("mode"), n.optString("item"));
        }
        save(ctx, KEY, result);
    }

    /** Remember when a reminder rang, for the Reminder check (last 30) */
    static void logFired(Context ctx, String title, String mode, long at) {
        JSONArray log = load(ctx, KEY_LOG);
        JSONArray out = new JSONArray();
        int start = Math.max(0, log.length() - 29);
        for (int i = start; i < log.length(); i++) {
            JSONObject o = log.optJSONObject(i);
            if (o != null) out.put(o);
        }
        try {
            JSONObject o = new JSONObject();
            o.put("title", title);
            o.put("mode", mode);
            o.put("at", at);
            o.put("fired", System.currentTimeMillis());
            out.put(o);
        } catch (JSONException ignored) {
            // plain values
        }
        save(ctx, KEY_LOG, out);
    }

    static JSONArray firedLog(Context ctx) {
        return load(ctx, KEY_LOG);
    }

    /** Cancel one reminder (e.g. a focus timer that was paused) */
    static void cancelOne(Context ctx, int id) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        JSONArray arr = load(ctx, KEY);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null || o.optInt("id") != id) continue;
            if (am != null) {
                am.cancel(broadcast(ctx, ACTION_FIRE, id, o.optString("title"), o.optString("body"),
                    o.optString("route"), o.optString("mode", MODE_ALARM), o.optString("item")));
            }
        }
        remove(ctx, id);
    }

    /** Cancel the app's regular reminders; snoozed and test ones stay */
    static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        JSONArray arr = load(ctx, KEY);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            if (o.optBoolean("keep", false) && o.optLong("at") > now) {
                keep.put(o);
                continue;
            }
            if (am != null) {
                am.cancel(broadcast(ctx, ACTION_FIRE, o.optInt("id"), o.optString("title"), o.optString("body"),
                    o.optString("route"), o.optString("mode", MODE_ALARM), o.optString("item")));
            }
        }
        save(ctx, KEY, keep);
    }

    /** After a restart or update: set every future reminder again */
    static void rescheduleAll(Context ctx) {
        createChannels(ctx);
        JSONArray arr = load(ctx, KEY);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null || o.optLong("at") <= now) continue;
            keep.put(o);
            setAlarm(ctx, o.optInt("id"), o.optLong("at"), o.optString("title"), o.optString("body"),
                o.optString("route"), o.optString("mode", MODE_ALARM), o.optString("item"));
        }
        save(ctx, KEY, keep);
    }

    static int snoozeId(int id) {
        return (id + 7919) & 0x3fffffff;
    }

    // ---- ringing ---------------------------------------------------------------------------

    static Notification build(Context ctx, int id, String title, String body, String route, String mode, String itemId) {
        boolean alarm = MODE_ALARM.equals(mode);
        boolean loud = MODE_LOUD.equals(mode);
        boolean quiet = MODE_QUIET.equals(mode);
        String channel = alarm ? CHANNEL_ALARM : loud ? CHANNEL_LOUD : quiet ? CHANNEL_QUIET : CHANNEL_NOTIFY;

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(0xFF0B7D63)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(alarm || loud ? NotificationCompat.PRIORITY_MAX : NotificationCompat.PRIORITY_HIGH)
            .setCategory(alarm ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setDeleteIntent(broadcast(ctx, ACTION_STOP, id, title, body, route, mode, itemId));

        if (alarm) {
            PendingIntent screen = screenIntent(ctx, id, title, body, route, mode, itemId);
            b.setContentIntent(screen)
                .setFullScreenIntent(screen, true)
                .addAction(0, "Stop", broadcast(ctx, ACTION_STOP, id, title, body, route, mode, itemId));
        } else {
            b.setContentIntent(openAppIntent(ctx, id, route));
            if (quiet) b.setSilent(true);
            else if (!loud) b.setDefaults(NotificationCompat.DEFAULT_ALL);
            if (itemId != null && !itemId.isEmpty()) {
                b.addAction(0, "Done", broadcast(ctx, ACTION_DONE, id, title, body, route, mode, itemId));
            }
        }
        b.addAction(0, "Snooze 10 min", broadcast(ctx, ACTION_SNOOZE, id, title, body, route, mode, itemId));
        return b.build();
    }

    @SuppressLint("MissingPermission")
    static void ring(Context ctx, int id, String title, String body, String route, String mode, String itemId) {
        createChannels(ctx);
        Notification n = build(ctx, id, title, body, route, mode, itemId);
        if (MODE_ALARM.equals(mode) || MODE_LOUD.equals(mode)) {
            Intent svc = new Intent(ctx, AlarmSoundService.class);
            svc.putExtra(EXTRA_ID, id);
            svc.putExtra(EXTRA_MODE, mode);
            svc.putExtra(AlarmSoundService.EXTRA_NOTIFICATION, n);
            try {
                ContextCompat.startForegroundService(ctx, svc);
                return;
            } catch (RuntimeException e) {
                // the phone refused a background service: show the notification and play the sound directly
                AlarmSoundService.playFallback(ctx, MODE_ALARM.equals(mode));
            }
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(id, n);
        } catch (SecurityException ignored) {
            // notifications not allowed
        }
    }

    /** Silence and remove a ringing reminder */
    static void stop(Context ctx, int id) {
        AlarmSoundService.stopRinging(id);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(id);
    }

    static void snooze(Context ctx, int id, String title, String body, String route, String mode, String itemId) {
        stop(ctx, id);
        schedule(ctx, snoozeId(id), System.currentTimeMillis() + SNOOZE_MS, title, body, route, mode, itemId, true);
    }

    /** Remember the item for the app to mark done when it next opens */
    static void done(Context ctx, int id, String itemId) {
        stop(ctx, id);
        if (itemId == null || itemId.isEmpty()) return;
        JSONArray arr = load(ctx, KEY_DONE);
        arr.put(itemId);
        save(ctx, KEY_DONE, arr);
    }
}
