package com.plantogrow.app;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlarmPlugin.class);
        super.onCreate(savedInstanceState);
        fitAroundBarsAndKeyboard();
        fromReminder(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        fromReminder(intent);
    }

    /**
     * Android 15 and later draw the app behind the status bar, the navigation bar and the
     * keyboard. Make the page end above whichever is taller at the bottom, so the field being
     * typed in stays visible. Older versions do this themselves (adjustResize in the manifest).
     */
    private void fitAroundBarsAndKeyboard() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        View page = getBridge().getWebView();
        ViewCompat.setOnApplyWindowInsetsListener(page, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets keyboard = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            lp.setMargins(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            v.setLayoutParams(lp);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(page);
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
