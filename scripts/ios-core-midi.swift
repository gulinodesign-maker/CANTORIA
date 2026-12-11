import Foundation
import CoreMIDI
import Capacitor

@objc(CantoriaBridgeViewController)
open class CantoriaBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(CantoriaMIDIPlugin())
    }
}

@objc(CantoriaMIDIPlugin)
public class CantoriaMIDIPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CantoriaMIDIPlugin"
    public let jsName = "CantoriaMIDI"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "pull", returnType: CAPPluginReturnPromise)]
    private var client = MIDIClientRef()
    private var port = MIDIPortRef()
    private var connectedSources = Set<MIDIEndpointRef>()
    private let lock = NSLock()
    private var events: [JSObject] = []
    private var seq = 0
    private var sourceName = ""
    private let midiQueue = DispatchQueue(label: "it.cantoria.midi.setup", qos: .userInitiated)
    override public func load() {
        // Do not initialize CoreMIDI while Capacitor is constructing its bridge.
    }
    private func ensureMIDI() {
        guard port == 0 else { return }
        if client == 0 {
            let status = MIDIClientCreateWithBlock("Cantoria MIDI" as CFString, &client) { [weak self] _ in
                guard let self = self else { return }
                self.midiQueue.async { [weak self] in self?.refreshSources() }
            }
            guard status == noErr, client != 0 else { client = 0; return }
        }
        let status = MIDIInputPortCreateWithBlock(client, "Cantoria Input" as CFString, &port) { [weak self] list, _ in
            guard let self = self, let offset = MemoryLayout<MIDIPacketList>.offset(of: \MIDIPacketList.packet) else { return }
            // Walk the original variable-length packet list, never a stack copy.
            var packet = UnsafeMutablePointer<MIDIPacket>(mutating: UnsafeRawPointer(list).advanced(by: offset).assumingMemoryBound(to: MIDIPacket.self))
            let count = Int(list.pointee.numPackets)
            for index in 0..<count {
                let length = min(Int(packet.pointee.length), MemoryLayout.size(ofValue: packet.pointee.data))
                let data = withUnsafeBytes(of: packet.pointee.data) { Array($0.prefix(length)) }
                var i = 0
                while i < data.count {
                    let status = data[i], kind = status & 0xF0
                    if (kind == 0xB0 || kind == 0x90 || kind == 0x80) && i + 2 < data.count {
                        self.lock.lock()
                        self.seq += 1
                        if kind == 0xB0 {
                            self.events.append(["seq": self.seq, "type": "cc", "controller": Int(data[i+1]), "value": Int(data[i+2]), "channel": Int(status & 0x0F)])
                        } else {
                            self.events.append(["seq": self.seq, "note": Int(data[i+1]), "channel": Int(status & 0x0F), "on": kind == 0x90 && data[i+2] > 0])
                        }
                        if self.events.count > 512 { self.events.removeFirst(self.events.count - 512) }
                        self.lock.unlock()
                        i += 3
                    } else if kind == 0xB0 || kind == 0xE0 || kind == 0xA0 { i += 3 }
                    else if kind == 0xC0 || kind == 0xD0 { i += 2 }
                    else { i += 1 }
                }
                if index + 1 < count { packet = MIDIPacketNext(packet) }
            }
        }
        if status != noErr { port = 0 }
    }
    // Source state is confined to midiQueue; packet events use their own lock.
    private func refreshSources() {
        guard port != 0 else { return }
        let count = MIDIGetNumberOfSources()
        var current = Set<MIDIEndpointRef>()
        var nameForSource = ""
        for i in 0..<count {
            let source = MIDIGetSource(i)
            guard source != 0 else { continue }
            if connectedSources.contains(source) || MIDIPortConnectSource(port, source, nil) == noErr {
                current.insert(source)
                var name: Unmanaged<CFString>?
                if MIDIObjectGetStringProperty(source, kMIDIPropertyDisplayName, &name) == noErr {
                    nameForSource = (name?.takeRetainedValue() as String?) ?? ""
                }
            }
        }
        for old in connectedSources.subtracting(current) { MIDIPortDisconnectSource(port, old) }
        connectedSources = current
        sourceName = nameForSource
    }
    @objc func pull(_ call: CAPPluginCall) {
        let after = call.getInt("after") ?? 0
        midiQueue.async { [weak self] in
            guard let self = self else { call.resolve(["events": [], "connected": false, "deviceName": ""]); return }
            self.ensureMIDI()
            self.refreshSources()
            self.lock.lock()
            let data = self.events.filter { ($0["seq"] as? Int ?? 0) > after }
            self.lock.unlock()
            let connected = !self.connectedSources.isEmpty
            let name = self.sourceName
            DispatchQueue.main.async { call.resolve(["events": data, "connected": connected, "deviceName": name]) }
        }
    }
    deinit { if port != 0 { MIDIPortDispose(port) }; if client != 0 { MIDIClientDispose(client) } }
}
