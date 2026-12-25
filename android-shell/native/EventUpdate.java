package ch.dynoforce.event;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import com.getcapacitor.JSObject;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

public final class EventUpdate extends BroadcastReceiver {
    private static final String REPO = "Vadergit/Dynoforce_Event_Website";
    private static final String APK = "DynoForce-Event.apk";
    private static final String TAG = "EventUpdate";
    private static final int LIMIT = 80 * 1024 * 1024;
    private static int staged = -1;

    static boolean enabled(Context c) {
        return Build.VERSION.SDK_INT >= 31 && c.getPackageManager().canRequestPackageInstalls();
    }

    private static InputStream open(String url) throws IOException {
        HttpsURLConnection http = (HttpsURLConnection)new URL(url).openConnection();
        http.setConnectTimeout(15000);
        http.setReadTimeout(30000);
        http.setUseCaches(false);
        http.setRequestProperty("User-Agent", "DynoForce-Event-Android");
        if (http.getResponseCode() != 200) {
            http.disconnect();
            throw new IOException("Download nicht verfügbar");
        }
        return http.getInputStream();
    }

    static JSObject check(Context c, boolean prepare) throws Exception {
        if (Build.VERSION.SDK_INT < 31) throw new IOException("Android 12 erforderlich");
        PackageManager pm = c.getPackageManager();
        PackageInfo current = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        long version = current.getLongVersionCode();
        String digest = null;
        StringBuilder json = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                open("https://api.github.com/repos/" + REPO + "/releases?per_page=20"), "UTF-8"))) {
            String line;
            while ((line = reader.readLine()) != null) {
                json.append(line);
                if (json.length() > 2000000) throw new IOException("Ungültiger Katalog");
            }
        }
        JSONArray releases = new JSONArray(json.toString());
        for (int i=0; i<releases.length(); i++) {
            JSONObject release = releases.getJSONObject(i);
            String tag = release.getString("tag_name");
            if (release.optBoolean("draft") || release.optBoolean("prerelease") ||
                    !tag.matches("android-v[1-9][0-9]{0,9}")) continue;
            long code = Long.parseLong(tag.substring("android-v".length()));
            if (code <= version) continue;
            JSONArray assets = release.getJSONArray("assets");
            for (int j=0; j<assets.length(); j++) {
                JSONObject asset = assets.getJSONObject(j);
                if (APK.equals(asset.optString("name")) && "uploaded".equals(asset.optString("state"))) {
                    version = code;
                    digest = asset.optString("digest");
                    break;
                }
            }
        }
        JSObject result = new JSObject();
        result.put("available", digest != null);
        result.put("tag", "android-v" + version);
        result.put("enabled", enabled(c));
        boolean manual = c.getSharedPreferences(TAG,0).getBoolean("manual",false);
        result.put("manual",manual);
        if (digest == null || !prepare || !enabled(c) || manual) return result;
        if (!digest.matches("sha256:[0-9a-f]{64}")) throw new IOException("Prüfsumme fehlt");
        File file = File.createTempFile("event-", ".apk", c.getCacheDir());
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[65536];
            try (InputStream in = open("https://github.com/" + REPO + "/releases/download/android-v" + version + "/" + APK);
                 FileOutputStream out = new FileOutputStream(file)) {
                int count, total = 0;
                while ((count = in.read(buffer)) != -1) {
                    if ((total += count) > LIMIT) throw new IOException("Update zu gross");
                    sha.update(buffer, 0, count);
                    out.write(buffer, 0, count);
                }
            }
            StringBuilder hash = new StringBuilder("sha256:");
            for (byte a : sha.digest()) hash.append(String.format("%02x", a & 255));
            if (!digest.contentEquals(hash)) throw new IOException("Prüfsumme stimmt nicht");
            PackageInfo next = pm.getPackageArchiveInfo(file.getPath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (next == null || !current.packageName.equals(next.packageName) ||
                next.getLongVersionCode() != version || next.signingInfo == null ||
                (next.applicationInfo.flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 ||
                !Arrays.equals(current.signingInfo.getApkContentsSigners(), next.signingInfo.getApkContentsSigners()))
                throw new IOException("Version oder Signatur ungültig");
            PackageInstaller installer = pm.getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(c.getPackageName());
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            int id = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(id);
                 FileInputStream in = new FileInputStream(file);
                 OutputStream out = session.openWrite("base.apk", 0, file.length())) {
                int n;
                while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                session.fsync(out);
            } catch (Exception e) {
                installer.abandonSession(id);
                throw e;
            }
            staged = id;
            result.put("session", id);
            Log.i(TAG, "Verified version " + version);
            return result;
        } finally { file.delete(); }
    }

    static void finish(Context c, int id, boolean install) throws IOException {
        if (id < 0 || id != staged) throw new IOException("Keine geprüfte Version");
        staged = -1;
        PackageInstaller installer = c.getPackageManager().getPackageInstaller();
        if (!install) { installer.abandonSession(id); return; }
        try (PackageInstaller.Session session = installer.openSession(id)) {
            Intent callback = new Intent(c, EventUpdate.class).setAction("ch.dynoforce.event.UPDATE_RESULT");
            PendingIntent status = PendingIntent.getBroadcast(c, id, callback,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            c.getSharedPreferences(TAG, 0).edit().putBoolean("resume", true).commit();
            session.commit(status.getIntentSender());
        }
    }

    @Override public void onReceive(Context c, Intent intent) {
        android.content.SharedPreferences prefs = c.getSharedPreferences(TAG, 0);
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            prefs.edit().remove("manual").apply();
            if (prefs.getBoolean("resume", false)) {
                prefs.edit().remove("resume").apply();
                c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
            return;
        }
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Log.i(TAG, "Installation status " + status);
        if (status != PackageInstaller.STATUS_SUCCESS) {
            prefs.edit().remove("resume").apply();
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                int id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
                if (id >= 0) c.getPackageManager().getPackageInstaller().abandonSession(id);
                prefs.edit().putBoolean("manual", true).apply();
            }
        }
    }
}
