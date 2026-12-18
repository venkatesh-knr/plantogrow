package com.plantogrow.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.DateFormat;
import java.util.Date;

/** Full-screen alarm shown over the lock screen: Stop, Snooze 10 min, Open. */
public class AlarmActivity extends Activity {

    private int id;
    private String title;
    private String body;
    private String route;
    private String mode;
    private String itemId;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        readIntent(getIntent());
        setContentView(buildView());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readIntent(intent);
        setContentView(buildView());
    }

    private void readIntent(Intent i) {
        id = i.getIntExtra(AlarmScheduler.EXTRA_ID, 0);
        title = i.getStringExtra(AlarmScheduler.EXTRA_TITLE);
        body = i.getStringExtra(AlarmScheduler.EXTRA_BODY);
        route = i.getStringExtra(AlarmScheduler.EXTRA_ROUTE);
        mode = i.getStringExtra(AlarmScheduler.EXTRA_MODE);
        itemId = i.getStringExtra(AlarmScheduler.EXTRA_ITEM);
        if (mode == null) mode = AlarmScheduler.MODE_ALARM;
        if (title == null) title = "PlanToGrow";
        if (body == null) body = "";
        if (route == null) route = "#/";
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private Button button(String label, int bg, int fg) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(fg);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(bg);
        shape.setCornerRadius(dp(18));
        b.setBackground(shape);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64));
        lp.topMargin = dp(14);
        b.setLayoutParams(lp);
        return b;
    }

    private LinearLayout buildView() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(48), dp(28), dp(48));
        root.setBackgroundColor(Color.parseColor("#0B4A5C"));

        TextView time = new TextView(this);
        time.setText(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()));
        time.setTextColor(Color.parseColor("#B2E6D4"));
        time.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        time.setGravity(Gravity.CENTER);
        root.addView(time);

        TextView t = new TextView(this);
        t.setText(title);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 32);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(16), 0, dp(8));
        root.addView(t);

        if (!body.isEmpty()) {
            TextView s = new TextView(this);
            s.setText(body);
            s.setTextColor(Color.parseColor("#D8F3E9"));
            s.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
            s.setGravity(Gravity.CENTER);
            root.addView(s);
        }

        LinearLayout spacer = new LinearLayout(this);
        spacer.setLayoutParams(new LinearLayout.LayoutParams(1, dp(40)));
        root.addView(spacer);

        Button stop = button("Stop", Color.parseColor("#0BB04B"), Color.WHITE);
        stop.setOnClickListener(v -> {
            AlarmScheduler.stop(this, id);
            finish();
        });
        root.addView(stop);

        Button snooze = button("Snooze 10 min", Color.parseColor("#FFFFFF"), Color.parseColor("#0B4A5C"));
        snooze.setOnClickListener(v -> {
            AlarmScheduler.snooze(this, id, title, body, route, mode, itemId);
            finish();
        });
        root.addView(snooze);

        Button open = button("Open PlanToGrow", Color.parseColor("#1A6275"), Color.WHITE);
        open.setOnClickListener(v -> {
            AlarmScheduler.stop(this, id);
            Intent i = new Intent(this, MainActivity.class);
            i.putExtra(AlarmScheduler.EXTRA_ROUTE, route);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
            finish();
        });
        root.addView(open);
        return root;
    }
}
