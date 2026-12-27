package com.plantogrow.app;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

/** Bridge for PlanToGrow's alarms (used by src/lib/native.ts). */
@CapacitorPlugin(name = "Alarm")
public class AlarmPlugin extends Plugin {

    private static String pendingRoute;

    /** Remember which screen to open when the app is started from an alarm */
    static void captureRoute(Intent intent) {
        if (intent != null && intent.hasExtra(AlarmScheduler.EXTRA_ROUTE)) {
            pendingRoute = intent.getStringExtra(AlarmScheduler.EXTRA_ROUTE);
            intent.removeExtra(AlarmScheduler.EXTRA_ROUTE);
        }
    }

    @Override
    public void load() {
        AlarmScheduler.createChannels(getContext());
    }

    /** alarms: [{ id, at (ms since 1970), title, body, route, mode, itemId, keep }] */
    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray list = call.getArray("alarms");
        if (list == null) {
            call.reject("alarms is required");
            return;
        }
        try {
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                AlarmScheduler.schedule(getContext(), o.getInt("id"), o.getLong("at"),
                    o.optString("title", "PlanToGrow"), o.optString("body", ""), o.optString("route", "#/"),
                    o.optString("mode", AlarmScheduler.MODE_NOTIFY), o.optString("itemId", ""), o.optBoolean("keep", false));
            }
            call.resolve();
        } catch (JSONException e) {
            call.reject("Bad alarm data: " + e.getMessage());
        }
    }

    /** Replace the whole schedule, changing only what differs (keeps reminders that are about to ring) */
    @PluginMethod
    public void replaceAll(PluginCall call) {
        JSArray list = call.getArray("alarms");
        if (list == null) list = new JSArray();
        AlarmScheduler.replaceAll(getContext(), list);
        call.resolve();
    }

    /** When recent reminders were due and when they actually rang */
    @PluginMethod
    public void history(PluginCall call) {
        JSObject r = new JSObject();
        try {
            r.put("items", new JSArray(AlarmScheduler.firedLog(getContext()).toString()));
        } catch (JSONException e) {
            r.put("items", new JSArray());
        }
        call.resolve(r);
    }

    /** on: hide this screen from recent apps and screenshots */
    @PluginMethod
    public void setSecure(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }

    /** ids: [number] */
    @PluginMethod
    public void cancel(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                AlarmScheduler.cancelOne(getContext(), ids.optInt(i));
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        AlarmScheduler.cancelAll(getContext());
        call.resolve();
    }

    /** Android 14+: full-screen alarms need "Full-screen notifications" access */
    @PluginMethod
    public void canUseFullScreen(PluginCall call) {
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            ok = nm == null || nm.canUseFullScreenIntent();
        }
        JSObject r = new JSObject();
        r.put("value", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        try {
            Intent i;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()));
            } else {
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open settings");
        }
    }

    /** How many reminders are set, and when the next one rings */
    @PluginMethod
    public void status(PluginCall call) {
        long[] st = AlarmScheduler.status(getContext());
        JSObject r = new JSObject();
        r.put("count", st[0]);
        if (st[1] > 0) r.put("next", st[1]);
        call.resolve(r);
    }

    /** The screen a reminder asked to open, and items marked Done from notifications, once */
    @PluginMethod
    public void consumeRoute(PluginCall call) {
        JSObject r = new JSObject();
        if (pendingRoute != null) r.put("route", pendingRoute);
        pendingRoute = null;
        try {
            r.put("done", new JSArray(AlarmScheduler.takeDone(getContext()).toString()));
        } catch (JSONException e) {
            r.put("done", new JSArray());
        }
        call.resolve(r);
    }
}
