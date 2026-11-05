import ExpoModulesCore
import Foundation
import AVFoundation

private final class StoryVideoProgressGate: @unchecked Sendable {
  private let lock = NSLock()
  private var last = -Double.infinity
  func allows(_ value: Double) -> Bool { lock.lock(); defer { lock.unlock() }; let now = ProcessInfo.processInfo.systemUptime; if value >= 1 || now-last >= 0.2 { last = now; return true }; return false }
}
public class DuyonaStoryVideoModule: Module {
  private var active: [String: StoryVideoCancellation] = [:]
  private let lock = NSLock()
  public func definition() -> ModuleDefinition {
    Name("DuyonaStoryVideo")
    Events("onProgress")
    // Read-only capabilities for the independent next camera. No camera session is opened.
    AsyncFunction("getCaptureCapabilities") { () -> [String: [String: Bool]] in
      func capabilities(_ position: AVCaptureDevice.Position) -> [String: Bool] {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) else {
          return ["available": false, "flash": false, "zoom": false]
        }
        return ["available": true, "flash": device.hasFlash, "zoom": device.maxAvailableVideoZoomFactor > 1]
      }
      return ["front": capabilities(.front), "back": capabilities(.back)]
    }
    AsyncFunction("probe") { (uri: String) async throws -> [String: Any] in try await StoryVideoEngine.probe(uri) }
    AsyncFunction("exportVideo") { (config: [String: Any]) async throws -> [String: Any] in
      guard let id = config["jobId"] as? String, id.range(of: "^[a-zA-Z0-9_-]+$", options: .regularExpression) != nil else { throw StoryVideoFailure(code: "CONFIG", message: "Geçersiz işlem kimliği.") }
      let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("story-video-export", isDirectory: true).resolvingSymlinksInPath().standardizedFileURL.path + "/"
      for key in ["outputUri", "coverUri"] {
        guard let uri = config[key] as? String else { throw StoryVideoFailure(code: "OUTPUT", message: "Çıktı yolu eksik.") }
        let url = try StoryVideoEngine.localURL(uri).standardizedFileURL
        guard url.resolvingSymlinksInPath().standardizedFileURL.path.hasPrefix(cache) else { throw StoryVideoFailure(code: "OUTPUT", message: "Çıktı alanı geçersiz.") }
      }
      let token = StoryVideoCancellation(), progressGate = StoryVideoProgressGate()
      try self.register(id, token)
      defer { self.remove(id) }
      do { return try await StoryVideoEngine.export(config, token: token) { value in if progressGate.allows(value) { self.sendEvent("onProgress", ["jobId": id, "progress": value]) } } }
      catch { if let error = error as? StoryVideoFailure { throw Exception(name: error.code, description: error.message, code: error.code) }; throw Exception(name: "VIDEO_CODEC_ERROR", description: "Video açılamadı veya codec desteklenmiyor.", code: "VIDEO_CODEC_ERROR") }
    }
    AsyncFunction("cancel") { (id: String) in self.cancel(id) }
    OnAppEntersBackground { self.cancelAll() }
    OnDestroy { self.cancelAll() }
  }
  private func cancelAll() { lock.lock(); let tokens = Array(active.values); lock.unlock(); tokens.forEach { $0.cancel() } }
  private func register(_ id: String, _ token: StoryVideoCancellation) throws {
    lock.lock(); defer { lock.unlock() }
    guard active.isEmpty else { throw StoryVideoFailure(code: "BUSY", message: "Video işlemi zaten sürüyor.") }
    active[id] = token
  }
  private func remove(_ id: String) { lock.lock(); active.removeValue(forKey: id); lock.unlock() }
  private func cancel(_ id: String) { lock.lock(); let token = active[id]; lock.unlock(); token?.cancel() }
}
