package ch.dynoforce.stand;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

// The home task survives replacement of the separate Event APK.
public final class StandActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int attempts;
    private long lastLaunch;
    private TextView status;
    private Button retry;
    private final Runnable launch = new Runnable() {
        @Override public void run() {
            if (!hasWindowFocus()) return;
            try {
                startActivity(new Intent(Intent.ACTION_MAIN)
                    .setClassName("ch.dynoforce.event", "ch.dynoforce.event.MainActivity")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                lastLaunch = android.os.SystemClock.elapsedRealtime();
            } catch (ActivityNotFoundException | SecurityException e) {
                if (++attempts < 15) handler.postDelayed(this, 1000);
                else showRetry();
            }
        }
    };

    private void showRetry() {
        status.setText("DynoForce Event konnte nicht geöffnet werden.");
        retry.setVisibility(Button.VISIBLE);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(0xfff8f8f4);
        status = new TextView(this);
        status.setTextSize(24);
        status.setTextColor(0xff19191c);
        retry = new Button(this);
        retry.setText("Erneut öffnen");
        retry.setOnClickListener(v -> schedule());
        layout.addView(status);
        layout.addView(retry);
        setContentView(layout);
    }

    private void schedule() {
        attempts = 0;
        retry.setVisibility(Button.GONE);
        status.setText("DynoForce Event wird geöffnet …");
        handler.removeCallbacks(launch);
        handler.postDelayed(launch, 800);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        handler.removeCallbacks(launch);
        if (!focused) return;
        // Avoid an endless restart loop if a broken update crashes at launch.
        if (lastLaunch > 0 && android.os.SystemClock.elapsedRealtime() - lastLaunch < 3000) showRetry();
        else schedule();
    }

    @Override protected void onPause() {
        handler.removeCallbacks(launch);
        super.onPause();
    }
}
