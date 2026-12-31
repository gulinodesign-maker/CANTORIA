package it.gulinodesign.cantoria;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "CantoriaUpdate")
public class CantoriaUpdatePlugin extends Plugin {
    static final String BASE = "https://github.com/gulinodesign-maker/CANTORIA/releases/download/";
    static final String MANIFEST = BASE + "android-latest/update.json";
    private static final long MAX_APK = 100L * 1024 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private HttpURLConnection connect(String address) throws Exception {
        URL url = new URL(address);
        for (int i = 0; i < 6; i++) {
            String host = url.getHost();
            if (!"https".equals(url.getProtocol()) ||
                !("github.com".equals(host) || host.endsWith(".githubusercontent.com")))
                throw new IOException("Origine aggiornamento non autorizzata");
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000); c.setReadTimeout(30000);
            c.setRequestProperty("Cache-Control", "no-cache");
            int status = c.getResponseCode();
            if (status >= 300 && status < 400) {
                String location = c.getHeaderField("Location"); c.disconnect();
                if (location == null) throw new IOException("Redirect non valido");
                url = new URL(url, location); continue;
            }
            if (status != 200) { c.disconnect(); throw new IOException("Server aggiornamenti: HTTP " + status); }
            return c;
        }
        throw new IOException("Troppi redirect");
    }
    private JSONObject manifest() throws Exception {
        HttpURLConnection c = connect(MANIFEST);
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) != -1) {
                if (out.size() + n > 16384) throw new IOException("Manifest troppo grande");
                out.write(buf, 0, n);
            }
            JSONObject m = new JSONObject(out.toString("UTF-8"));
            long build = m.getLong("build");
            String version = m.getString("version");
            if (build < 1 || build > 2100000000 || !version.matches("[0-9]+(\\.[0-9]+){1,2}") ||
                !getContext().getPackageName().equals(m.getString("package")) ||
                !m.getString("sha256").matches("[a-f0-9]{64}") ||
                !m.getString("url").equals(BASE + "android-v" + version + "-b" + build + "/Cantoria.apk"))
                throw new IOException("Manifest non valido");
            return m;
        } finally { c.disconnect(); }
    }
    private int signatureFlag() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    private PackageInfo installed() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), signatureFlag());
    }
    private long build(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }
    private Signature[] signatures(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 && p.signingInfo != null ? p.signingInfo.getApkContentsSigners() : p.signatures;
    }
    private boolean sameSigner(PackageInfo a, PackageInfo b) {
        Signature[] x = signatures(a), y = signatures(b);
        return x != null && y != null && x.length == 1 && y.length == 1 && x[0].equals(y[0]);
    }
    @PluginMethod public void check(PluginCall call) {
        worker.execute(() -> {
            try {
                PackageInfo p = installed(); JSONObject m = manifest();
                JSObject result = new JSObject();
                result.put("available", m.getLong("build") > build(p));
                result.put("installedBuild", build(p)); result.put("build", m.getLong("build"));
                result.put("version", m.getString("version")); call.resolve(result);
            } catch (Exception e) { call.reject("Verifica aggiornamenti non riuscita: " + e.getMessage()); }
        });
    }
    @PluginMethod public void install(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())));
                    JSObject result = new JSObject(); result.put("permissionRequired", true); call.resolve(result);
                } catch (Exception e) { call.reject("Autorizzazione installazione non disponibile"); }
            });
            return;
        }
        worker.execute(() -> {
            File apk = null; boolean handedOff = false;
            try {
                JSONObject m = manifest(); PackageInfo old = installed();
                if (m.getLong("build") <= build(old)) throw new IOException("Nessun aggiornamento disponibile");
                File dir = new File(getContext().getCacheDir(), "cantoria-updates");
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("Cache non disponibile");
                apk = new File(dir, "Cantoria-" + m.getLong("build") + ".apk");
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                HttpURLConnection c = connect(m.getString("url"));
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                    byte[] buf = new byte[32768]; int n; long total = 0;
                    while ((n = in.read(buf)) != -1) {
                        total += n; if (total > MAX_APK) throw new IOException("APK troppo grande");
                        digest.update(buf, 0, n); out.write(buf, 0, n);
                    }
                } finally { c.disconnect(); }
                StringBuilder hex = new StringBuilder();
                for (byte b : digest.digest()) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
                if (!hex.toString().equals(m.getString("sha256"))) throw new IOException("SHA-256 non corrispondente");
                PackageInfo candidate = getContext().getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), signatureFlag());
                if (candidate == null || !old.packageName.equals(candidate.packageName) ||
                    build(candidate) != m.getLong("build") || !sameSigner(old, candidate))
                    throw new IOException("Firma o versione APK incompatibile");
                Uri uri = FileProvider.getUriForFile(getContext(), old.packageName + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                File downloaded = apk;
                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(intent);
                        JSObject result = new JSObject(); result.put("installerOpened", true); call.resolve(result);
                    } catch (Exception e) { downloaded.delete(); call.reject("Impossibile aprire l’installazione"); }
                });
                handedOff = true;
            } catch (Exception e) { call.reject("Aggiornamento non riuscito: " + e.getMessage()); }
            finally { if (!handedOff && apk != null) apk.delete(); }
        });
    }
    @Override protected void handleOnDestroy() { worker.shutdownNow(); }
}
