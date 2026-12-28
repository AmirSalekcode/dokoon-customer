package ir.loghmechiapp.plugins;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.os.VibrationEffect;
import android.util.Base64;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import android.os.Vibrator;
import android.view.WindowManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Dokoon's native bridge (KAN-72), registered by both apps' MainActivity. JS side: src/lib/native.ts.
 * - secureGet / secureSet / secureRemove: Keystore-encrypted session storage (D-38).
 * - keepAwake: the screen stays on during the restaurant shift.
 * - vibrate: the new-order alert pattern.
 * - notifyOrder / cancelOrder / requestNotifications: local new-order notification with the alert sound
 *   while the app is in the background and the live socket is still connected (real push waits for D-50).
 * - Courier app only (KAN-104): location / notification / battery-exemption states and requests, and the
 *   foreground location service (LocationService). The courier manifest declares the permissions and the
 *   service; the other apps never call these methods.
 */
@CapacitorPlugin(
    name = "DokoonNative",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }
        ),
    }
)
public class DokoonNativePlugin extends Plugin {
    static final String CHANNEL = "new_orders_v1";
    private static final int NOTIFICATION_ID = 1;

    private SecureStore store;

    @Override
    public void load() {
        store = new SecureStore(getContext());
        LocationService.setSink(
            new LocationService.Sink() {
                @Override
                public void onFix(double lat, double lng, long at) {
                    JSObject r = new JSObject();
                    r.put("lat", lat);
                    r.put("lng", lng);
                    r.put("at", at);
                    notifyListeners("location", r);
                }

                @Override
                public void onError(String kind) {
                    JSObject r = new JSObject();
                    r.put("kind", kind);
                    notifyListeners("locationError", r);
                }
            }
        );
    }

    @Override
    protected void handleOnDestroy() {
        LocationService.setSink(null);
        super.handleOnDestroy();
    }

    // ---- Courier: permissions (KAN-104) ----

    /** granted | denied | prompt (Capacitor's prompt-with-rationale counts as prompt). */
    private String stateOf(String alias) {
        PermissionState st = getPermissionState(alias);
        if (st == PermissionState.GRANTED) return "granted";
        if (st == PermissionState.DENIED) return "denied";
        return "prompt";
    }

    private static JSObject state(String value) {
        JSObject r = new JSObject();
        r.put("state", value);
        return r;
    }

    @PluginMethod
    public void locationState(PluginCall call) {
        call.resolve(state(stateOf("location")));
    }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            call.resolve(state("granted"));
            return;
        }
        requestPermissionForAlias("location", call, "onLocationAnswer");
    }

    @PermissionCallback
    private void onLocationAnswer(PluginCall call) {
        call.resolve(state(stateOf("location")));
    }

    /** Notifications: below Android 13 there is no runtime prompt, only the app's notification switch. */
    @PluginMethod
    public void notificationState(PluginCall call) {
        if (notificationsOn()) call.resolve(state("granted"));
        else if (Build.VERSION.SDK_INT < 33) call.resolve(state("denied"));
        else call.resolve(state(stateOf("notifications")));
    }

    private boolean batteryExempt() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    @PluginMethod
    public void batteryState(PluginCall call) {
        call.resolve(state(batteryExempt() ? "granted" : "prompt"));
    }

    /** The system «allow running in the background» dialog; its settings list where a phone lacks the dialog. */
    @PluginMethod
    public void requestBattery(PluginCall call) {
        if (batteryExempt()) {
            call.resolve(state("granted"));
            return;
        }
        Intent ask = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        ask.setData(Uri.parse("package:" + getContext().getPackageName()));
        Intent list = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        PackageManager pm = getContext().getPackageManager();
        Intent use = ask.resolveActivity(pm) != null ? ask : list.resolveActivity(pm) != null ? list : null;
        if (use == null) {
            call.resolve(state("unsupported"));
            return;
        }
        startActivityForResult(call, use, "onBatteryAnswer");
    }

    @ActivityCallback
    private void onBatteryAnswer(PluginCall call, ActivityResult result) {
        if (call == null) return;
        call.resolve(state(batteryExempt() ? "granted" : "prompt"));
    }

    /** The app's own system settings page (a permission the courier blocked for good). */
    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getActivity().startActivity(i);
        call.resolve();
    }

    // ---- Courier: foreground location service (KAN-104) ----

    @PluginMethod
    public void startLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.resolve(result("started", false));
            return;
        }
        LocationService.start(getContext(), call.getString("title", ""), call.getString("text", ""));
        call.resolve(result("started", true));
    }

    @PluginMethod
    public void stopLocation(PluginCall call) {
        LocationService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void secureGet(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("value", store.get(call.getString("key", "")));
        call.resolve(ret);
    }

    @PluginMethod
    public void secureSet(PluginCall call) {
        try {
            store.set(call.getString("key", ""), call.getString("value", ""));
            call.resolve();
        } catch (Exception e) {
            call.reject("secure storage unavailable", e);
        }
    }

    @PluginMethod
    public void secureRemove(PluginCall call) {
        store.remove(call.getString("key", ""));
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity()
            .runOnUiThread(() -> {
                if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                call.resolve(result("ok", true));
            });
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        JSArray arr = call.getArray("pattern", new JSArray());
        if (v == null || !v.hasVibrator()) {
            call.resolve(result("ok", false));
            return;
        }
        try {
            long[] timings = new long[arr.length() + 1]; // leading 0 = start at once
            long total = 0;
            for (int i = 0; i < arr.length(); i++) {
                timings[i + 1] = arr.getLong(i);
                total += timings[i + 1];
            }
            if (total == 0) v.cancel();
            else v.vibrate(VibrationEffect.createWaveform(timings, -1));
            call.resolve(result("ok", true));
        } catch (Exception e) {
            call.resolve(result("ok", false));
        }
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(result("granted", notificationsOn()));
            return;
        }
        requestPermissionForAlias("notifications", call, "onNotificationsAnswer");
    }

    @PermissionCallback
    private void onNotificationsAnswer(PluginCall call) {
        call.resolve(result("granted", notificationsOn()));
    }

    @PluginMethod
    public void notifyOrder(PluginCall call) {
        String id = call.getString("id", "");
        if (id.isEmpty() || !notificationsOn()) {
            call.resolve(result("shown", false));
            return;
        }
        ensureChannel();
        Context ctx = getContext();
        // Tap → the app's own deep link (scheme = package id), handled by src/panel/native/app.ts.
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(ctx.getPackageName() + "://order/" + Uri.encode(id)));
        open.setPackage(ctx.getPackageName());
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            ctx,
            id.hashCode(),
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(call.getString("title", ""))
            .setContentText(call.getString("body", ""))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setAutoCancel(true)
            .setContentIntent(pi);
        try {
            NotificationManagerCompat.from(ctx).notify(id, NOTIFICATION_ID, b.build());
            call.resolve(result("shown", true));
        } catch (SecurityException e) {
            call.resolve(result("shown", false));
        }
    }

    @PluginMethod
    public void cancelOrder(PluginCall call) {
        NotificationManagerCompat.from(getContext()).cancel(call.getString("id", ""), NOTIFICATION_ID);
        call.resolve();
    }

    /**
     * Exported file (statement PDF / Excel, KAN-75): the WebView cannot download blobs, so the file is written
     * to the app cache and handed to the system share sheet (save to Files, Drive, send to the accountant…).
     */
    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name", "");
        String data = call.getString("base64", "");
        String mime = call.getString("mime", "application/octet-stream");
        if (!name.matches("[A-Za-z0-9._-]{1,80}") || data.isEmpty()) {
            call.reject("invalid file");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "exports");
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("no cache dir");
            File file = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, call.getString("title", name));
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve(result("shared", true));
        } catch (Exception e) {
            call.reject("share failed", e);
        }
    }

    private boolean notificationsOn() {
        return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }

    /** High-importance channel with our own alert sound (res/raw/new_order.wav, D-98). */
    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "سفارش جدید", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("هشدار سفارش تازه وقتی اپ در پس‌زمینه است");
        Uri sound = Uri.parse("android.resource://" + getContext().getPackageName() + "/raw/new_order");
        ch.setSound(
            sound,
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 400, 150, 400 });
        nm.createNotificationChannel(ch);
    }

    private static JSObject result(String key, boolean value) {
        JSObject r = new JSObject();
        r.put(key, value);
        return r;
    }
}
