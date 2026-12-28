package ir.loghmechiapp.plugins;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Courier foreground location service (KAN-104, courier rule 3). Runs only between DokoonNative.startLocation
 * (the courier went online or has an active order) and stopLocation; the persistent notification says so the
 * whole time. Positions go to the WebView through {@link Sink}; the web layer throttles and sends them
 * (src/courier/location/tracker.ts). Declared only in the courier app's manifest, never in the other apps.
 * No background-location permission: the service is started while the app is in front («while in use»).
 */
public class LocationService extends Service implements LocationListener {
    static final String CHANNEL = "location_v1";
    static final int NOTIFICATION_ID = 7001;
    static final long MIN_TIME_MS = 5_000;
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_TEXT = "text";

    /** Receives fixes and errors; set by the plugin while the bridge is alive. */
    interface Sink {
        void onFix(double lat, double lng, long at);

        void onError(String kind);
    }

    private static Sink sink;
    private static boolean running;
    private LocationManager lm;

    static void setSink(Sink s) {
        sink = s;
    }

    static boolean isRunning() {
        return running;
    }

    static void start(Context ctx, String title, String text) {
        Intent i = new Intent(ctx, LocationService.class);
        i.putExtra(EXTRA_TITLE, title);
        i.putExtra(EXTRA_TEXT, text);
        ContextCompat.startForegroundService(ctx, i);
    }

    static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, LocationService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        String text = intent != null ? intent.getStringExtra(EXTRA_TEXT) : null;
        Notification n = notification(title == null ? "" : title, text == null ? "" : text);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(NOTIFICATION_ID, n);
        } catch (RuntimeException e) {
            // No location permission, or Android refused a start from the background.
            emitError("denied");
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        listen();
        // Not sticky: if Android kills the process the web layer (which sends positions) is gone too, and the
        // courier sees «آفلاین» on the next start (no silent tracking).
        return START_NOT_STICKY;
    }

    private void listen() {
        if (lm != null) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            emitError("denied");
            return;
        }
        lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        boolean any = false;
        for (String p : new String[] { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
            try {
                if (lm.isProviderEnabled(p)) {
                    lm.requestLocationUpdates(p, MIN_TIME_MS, 0f, this, Looper.getMainLooper());
                    any = true;
                    Location last = lm.getLastKnownLocation(p);
                    if (last != null && System.currentTimeMillis() - last.getTime() < 60_000) onLocationChanged(last);
                }
            } catch (SecurityException | IllegalArgumentException ignored) {
                // provider missing on this device
            }
        }
        if (!any) emitError("unavailable");
    }

    @Override
    public void onLocationChanged(Location l) {
        Sink s = sink;
        if (s != null) s.onFix(l.getLatitude(), l.getLongitude(), l.getTime() > 0 ? l.getTime() : System.currentTimeMillis());
    }

    @Override
    public void onProviderDisabled(String provider) {
        if (lm == null) return;
        boolean gps = lm.isProviderEnabled(LocationManager.GPS_PROVIDER);
        boolean net = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        if (!gps && !net) emitError("unavailable");
    }

    @Override
    public void onProviderEnabled(String provider) {
        if (lm == null) return;
        try {
            lm.requestLocationUpdates(provider, MIN_TIME_MS, 0f, this, Looper.getMainLooper());
        } catch (SecurityException | IllegalArgumentException ignored) {
            // permission withdrawn meanwhile
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // The courier swiped the app away: the web layer is gone, so stop tracking instead of running headless.
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (lm != null) lm.removeUpdates(this);
        lm = null;
        running = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void emitError(String kind) {
        Sink s = sink;
        if (s != null) s.onError(kind);
    }

    private Notification notification(String title, String text) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "ارسال موقعیت", NotificationManager.IMPORTANCE_LOW);
                ch.setDescription("تا وقتی آنلاین هستید یا سفارش فعال دارید");
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = open == null
            ? null
            : PendingIntent.getActivity(this, NOTIFICATION_ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pi)
            .build();
    }
}
