package ir.loghmechiapp.courier;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import ir.loghmechiapp.plugins.DokoonNativePlugin;

/**
 * Courier app shell (KAN-103).
 * - Phones (smallest width < 600dp) are locked to portrait; tablets rotate freely (the courier app has a
 *   side rail from 720px, KAN-102).
 * - The WebView may play sound without a tap, so the new-offer alert can ring even when the courier went
 *   online in an earlier launch (the browser needs the tap on the online switch to unlock audio).
 * - Native features (Keystore session, keep-awake, vibration, notifications) come from Dokoon's shared
 *   plugin; the foreground location service and battery exemption join in KAN-104.
 */
public class MainActivity extends BridgeActivity {
    static final int TABLET_MIN_DP = 600;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DokoonNativePlugin.class);
        super.onCreate(savedInstanceState);
        boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= TABLET_MIN_DP;
        setRequestedOrientation(
            tablet ? ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        );
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
    }
}
