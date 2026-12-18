package com.plantogrow.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives the app's own reminder, Stop, Snooze and Done events (not exported). */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        int id = intent.getIntExtra(AlarmScheduler.EXTRA_ID, 0);
        String title = orElse(intent.getStringExtra(AlarmScheduler.EXTRA_TITLE), "PlanToGrow");
        String body = orElse(intent.getStringExtra(AlarmScheduler.EXTRA_BODY), "");
        String route = orElse(intent.getStringExtra(AlarmScheduler.EXTRA_ROUTE), "#/");
        String mode = orElse(intent.getStringExtra(AlarmScheduler.EXTRA_MODE), AlarmScheduler.MODE_ALARM);
        String itemId = intent.getStringExtra(AlarmScheduler.EXTRA_ITEM);

        switch (action) {
            case AlarmScheduler.ACTION_FIRE:
                AlarmScheduler.remove(ctx, id);
                AlarmScheduler.logFired(ctx, title, mode, intent.getLongExtra(AlarmScheduler.EXTRA_AT, 0L));
                AlarmScheduler.ring(ctx, id, title, body, route, mode, itemId);
                break;
            case AlarmScheduler.ACTION_STOP:
                AlarmScheduler.stop(ctx, id);
                break;
            case AlarmScheduler.ACTION_SNOOZE:
                AlarmScheduler.snooze(ctx, id, title, body, route, mode, itemId);
                break;
            case AlarmScheduler.ACTION_DONE:
                AlarmScheduler.done(ctx, id, itemId);
                break;
            default:
                break;
        }
    }

    private static String orElse(String v, String fallback) {
        return v == null ? fallback : v;
    }
}
