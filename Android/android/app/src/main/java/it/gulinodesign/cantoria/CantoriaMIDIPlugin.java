package it.gulinodesign.cantoria;

import android.content.Context;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Collection;

@CapacitorPlugin(name = "CantoriaMIDI")
public class CantoriaMIDIPlugin extends Plugin {
    private static final int BUFFER_LIMIT = 1024;
    private static final int USB = MidiDeviceInfo.TYPE_USB;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<JSObject> events = new ArrayDeque<>();
    private long sequence;
    private volatile long generation;
    private volatile String deviceName = "";
    private MidiManager manager;
    private MidiDevice device;
    private MidiOutputPort output;
    private boolean running;
    private int selected = -1;
    private MidiManager.DeviceCallback callback;

    @Override public void load() {
        manager = (MidiManager) getContext().getSystemService(Context.MIDI_SERVICE);
        main.post(this::start);
    }
    @Override protected void handleOnResume() { main.post(this::start); }
    @Override protected void handleOnPause() { main.post(this::stop); }
    @Override protected void handleOnDestroy() { main.post(this::stop); }

    private void start() {
        if (manager == null || running) return;
        running = true;
        callback = new MidiManager.DeviceCallback() {
            @Override public void onDeviceAdded(MidiDeviceInfo info) { connect(); }
            @Override public void onDeviceRemoved(MidiDeviceInfo info) {
                if (info.getId() == selected) { disconnect(); connect(); }
            }
        };
        if (Build.VERSION.SDK_INT >= 33)
            manager.registerDeviceCallback(MidiManager.TRANSPORT_MIDI_BYTE_STREAM, main::post, callback);
        else manager.registerDeviceCallback(callback, main);
        connect();
    }
    private void stop() {
        if (!running) return;
        running = false;
        manager.unregisterDeviceCallback(callback);
        disconnect();
    }
    @SuppressWarnings("deprecation")
    private void connect() {
        if (!running || selected != -1) return;
        Collection<MidiDeviceInfo> devices = Build.VERSION.SDK_INT >= 33
            ? manager.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM)
            : Arrays.asList(manager.getDevices());
        for (MidiDeviceInfo info : devices) {
            if (info.getType() != USB || info.getOutputPortCount() == 0) continue;
            selected = info.getId();
            long token = ++generation;
            try { manager.openDevice(info, opened -> finishOpen(info, opened, token), main); }
            catch (RuntimeException error) { selected = -1; continue; }
            break;
        }
    }
    private void finishOpen(MidiDeviceInfo info, MidiDevice opened, long token) {
        if (!running || token != generation) { close(opened); return; }
        if (opened == null) { disconnect(); return; }
        MidiOutputPort port;
        try { port = opened.openOutputPort(0); }
        catch (RuntimeException error) { close(opened); disconnect(); return; }
        if (port == null) { close(opened); disconnect(); return; }
        device = opened;
        output = port;
        String name = info.getProperties().getString(MidiDeviceInfo.PROPERTY_NAME);
        deviceName = (name == null || name.trim().isEmpty()) ? "USB MIDI" : name;
        MidiDecoder decoder = new MidiDecoder((status, a, b) -> record(token, status, a, b));
        output.connect(new MidiReceiver() {
            @Override public synchronized void onSend(byte[] bytes, int offset, int count, long timestamp) {
                decoder.accept(bytes, offset, count);
            }
        });
    }
    private void disconnect() {
        ++generation;
        synchronized (events) {
            events.clear();
            if (!deviceName.isEmpty()) for (int channel = 0; channel < 16; channel++) {
                add(0xB0 | channel, 64, 0);
                add(0xB0 | channel, 123, 0);
            }
            deviceName = "";
        }
        try { if (output != null) output.close(); } catch (IOException ignored) { }
        close(device);
        output = null;
        device = null;
        selected = -1;
    }
    private static void close(MidiDevice device) {
        try { if (device != null) device.close(); } catch (IOException ignored) { }
    }
    private void record(long token, int status, int a, int b) {
        int type = status & 0xF0;
        if (type != 0x80 && type != 0x90 && type != 0xB0) return;
        synchronized (events) { if (token == generation) add(status, a, b); }
    }
    private void add(int status, int a, int b) {
        JSObject event = new JSObject();
        event.put("seq", ++sequence);
        event.put("channel", status & 15);
        int type = status & 0xF0;
        if (type == 0xB0) {
            event.put("type", "cc");
            event.put("controller", a);
            event.put("value", b);
        } else {
            event.put("type", "note");
            event.put("note", a);
            event.put("on", type == 0x90 && b != 0);
        }
        events.addLast(event);
        while (events.size() > BUFFER_LIMIT) events.removeFirst();
    }
    @PluginMethod public void pull(PluginCall call) {
        long after = call.getData().optLong("after", 0L);
        JSArray batch = new JSArray();
        JSObject response = new JSObject();
        synchronized (events) {
            while (!events.isEmpty() && events.peekFirst().optLong("seq") <= after) events.removeFirst();
            for (JSObject event : events) batch.put(event);
            response.put("connected", !deviceName.isEmpty());
            response.put("deviceName", deviceName);
            response.put("events", batch);
        }
        call.resolve(response);
    }
}
