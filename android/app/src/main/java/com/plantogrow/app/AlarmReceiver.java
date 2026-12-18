package com.plantogrow.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives the app's own alarm, Stop and Snooze events (not exported). */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        int id = intent.getIntExtra(AlarmScheduler.EXTRA_ID, 0);
        String title = intent.getStringExtra(AlarmScheduler.EXTRA_TITLE);
        String body = intent.getStringExtra(AlarmScheduler.EXTRA_BODY);
        String route = intent.getStringExtra(AlarmScheduler.EXTRA_ROUTE);
        if (title == null) title = "PlanToGrow";
        if (body == null) body = "";
        if (route == null) route = "#/";

        switch (action) {
            case AlarmScheduler.ACTION_FIRE:
                AlarmScheduler.remove(ctx, id);
                AlarmScheduler.ring(ctx, id, title, body, route);
                break;
            case AlarmScheduler.ACTION_STOP:
                AlarmScheduler.stop(ctx, id);
                break;
            case AlarmScheduler.ACTION_SNOOZE:
                AlarmScheduler.snooze(ctx, id, title, body, route);
                break;
            default:
                break;
        }
    }
}
