package com.jetarena.game;

import android.content.Context;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Pont entre le jeu (JavaScript) et le serveur de salle local. */
@CapacitorPlugin(name = "Lan")
public class LanPlugin extends Plugin {

    private LanServer server;
    private LanServer.Discovery discovery;
    private WifiManager.MulticastLock lock;

    @PluginMethod
    public void startHost(PluginCall call) {
        Integer port = call.getInt("port", 8080);
        String info = call.getString("info", "{}");
        try {
            if (server != null) server.stop();
            server = new LanServer(this::readAsset);
            server.setInfo(info);
            int p = server.start(port == null ? 8080 : port);
            JSObject r = new JSObject();
            r.put("port", p);
            r.put("key", server.getKey());
            r.put("ips", addresses());
            call.resolve(r);
        } catch (Exception e) {
            server = null;
            call.reject("Impossible d'ouvrir la salle : " + e.getMessage());
        }
    }

    @PluginMethod
    public void updateInfo(PluginCall call) {
        if (server != null) server.setInfo(call.getString("info", "{}"));
        call.resolve();
    }

    @PluginMethod
    public void stopHost(PluginCall call) {
        if (server != null) server.stop();
        server = null;
        call.resolve();
    }

    @PluginMethod
    public void getAddresses(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ips", addresses());
        call.resolve(r);
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        try {
            if (discovery == null) {
                acquireLock();
                discovery = new LanServer.Discovery();
                discovery.start((ip, json) -> {
                    try {
                        JSObject room = new JSObject();
                        room.put("ip", ip);
                        room.put("data", new JSONObject(json));
                        notifyListeners("room", room);
                    } catch (Exception ignored) {
                    }
                });
            }
            call.resolve();
        } catch (Exception e) {
            discovery = null;
            releaseLock();
            call.reject("Recherche impossible : " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        stopSearch();
        call.resolve();
    }

    @PluginMethod
    public void exit(PluginCall call) {
        call.resolve();
        getActivity().finish();
    }

    @Override
    protected void handleOnDestroy() {
        stopSearch();
        if (server != null) server.stop();
        server = null;
    }

    private void stopSearch() {
        if (discovery != null) discovery.stop();
        discovery = null;
        releaseLock();
    }

    private void acquireLock() {
        try {
            WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null && lock == null) {
                lock = wm.createMulticastLock("jetarena");
                lock.setReferenceCounted(false);
                lock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseLock() {
        try {
            if (lock != null && lock.isHeld()) lock.release();
        } catch (Exception ignored) {
        }
        lock = null;
    }

    private JSArray addresses() {
        JSArray a = new JSArray();
        for (String ip : LanServer.localAddresses()) a.put(ip);
        return a;
    }

    private byte[] readAsset(String path) {
        try (InputStream in = getContext().getAssets().open("public/" + path)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }
}
