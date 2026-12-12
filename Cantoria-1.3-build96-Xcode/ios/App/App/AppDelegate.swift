import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {

        // CANTORIA_FOREGROUND_SCREEN_AWAKE_V38
        // The score must remain readable during a whole liturgy, even without
        // touches. Re-enable the iOS idle timer when Cantoria is not active.
        NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { _ in
            UIApplication.shared.isIdleTimerDisabled = true
        }
        NotificationCenter.default.addObserver(
            forName: UIApplication.willResignActiveNotification,
            object: nil,
            queue: .main
        ) { _ in
            UIApplication.shared.isIdleTimerDisabled = false
        }
        NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification,
            object: nil,
            queue: .main
        ) { _ in
            UIApplication.shared.isIdleTimerDisabled = false
        }
        if application.applicationState == .active {
            application.isIdleTimerDisabled = true
        }

        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

// CANTORIA_CORE_MIDI_V64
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
    override public func load() {
        MIDIClientCreateWithBlock("Cantoria MIDI" as CFString, &client) { [weak self] _ in self?.refreshSources() }
        MIDIInputPortCreateWithBlock(client, "Cantoria Input" as CFString, &port) { [weak self] list, _ in
            guard let self = self else { return }
            var packet = list.pointee.packet
            for _ in 0..<Int(list.pointee.numPackets) {
                let data = withUnsafeBytes(of: packet.data) { Array($0.prefix(Int(packet.length))) }
                var i = 0
                while i < data.count {
                    let status = data[i], kind = status & 0xF0
                    if (kind == 0xB0) && i + 2 < data.count {
                        self.lock.lock(); self.seq += 1
                        self.events.append(["seq": self.seq, "type": "cc", "controller": Int(data[i+1]), "value": Int(data[i+2]), "channel": Int(status & 0x0F)])
                        self.lock.unlock(); i += 3
                    } else if (kind == 0x90 || kind == 0x80) && i + 2 < data.count {
                        let note = Int(data[i+1]), velocity = Int(data[i+2])
                        self.lock.lock(); self.seq += 1
                        self.events.append(["seq": self.seq, "note": note, "channel": Int(status & 0x0F), "on": kind == 0x90 && velocity > 0])
                        if self.events.count > 512 { self.events.removeFirst(self.events.count - 512) }
                        self.lock.unlock(); i += 3
                    } else if kind == 0xB0 || kind == 0xE0 || kind == 0xA0 { i += 3 }
                    else if kind == 0xC0 || kind == 0xD0 { i += 2 }
                    else { i += 1 }
                }
                packet = MIDIPacketNext(&packet).pointee
            }
        }
        refreshSources()
    }
    private func refreshSources() {
        lock.lock(); defer { lock.unlock() }
        let count = MIDIGetNumberOfSources()
        var current = Set<MIDIEndpointRef>()
        for i in 0..<count {
            let source = MIDIGetSource(i)
            guard source != 0 else { continue }
            current.insert(source)
            if !connectedSources.contains(source) { MIDIPortConnectSource(port, source, nil) }
            var name: Unmanaged<CFString>?
            if MIDIObjectGetStringProperty(source, kMIDIPropertyDisplayName, &name) == noErr { sourceName = (name?.takeRetainedValue() as String?) ?? "" }
        }
        for old in connectedSources.subtracting(current) { MIDIPortDisconnectSource(port, old) }
        connectedSources = current
        if current.isEmpty { sourceName = "" }
    }
    @objc func pull(_ call: CAPPluginCall) {
        refreshSources()
        let after = call.getInt("after") ?? 0
        lock.lock()
        let data = events.filter { ($0["seq"] as? Int ?? 0) > after }
        let count = connectedSources.count
        let name = sourceName
        lock.unlock()
        call.resolve(["events": data, "connected": count > 0, "deviceName": name])
    }
    deinit { if port != 0 { MIDIPortDispose(port) }; if client != 0 { MIDIClientDispose(client) } }
}
