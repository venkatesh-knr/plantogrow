package com.plantogrow.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlarmPlugin.class);
        super.onCreate(savedInstanceState);
        fromReminder(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        fromReminder(intent);
    }

    /** Opened by tapping a reminder: silence it and remember which screen to show */
    private void fromReminder(Intent intent) {
        if (intent == null) return;
        if (intent.hasExtra(AlarmScheduler.EXTRA_ID)) {
            AlarmScheduler.stop(this, intent.getIntExtra(AlarmScheduler.EXTRA_ID, 0));
            intent.removeExtra(AlarmScheduler.EXTRA_ID);
        }
        AlarmPlugin.captureRoute(intent);
    }
}
