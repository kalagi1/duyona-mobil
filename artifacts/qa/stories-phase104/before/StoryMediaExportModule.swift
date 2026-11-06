import ExpoModulesCore
import AVFoundation
import CoreImage
import ImageIO
import Photos
import UniformTypeIdentifiers

struct StoryExportError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
  init(_ message: String) { self.message = message }
}
final class ExportCancellation: @unchecked Sendable {
  private let lock = NSLock()
  private var cancelled = false
  func cancel() { lock.lock(); cancelled = true; lock.unlock() }
  func check() throws { lock.lock(); let value = cancelled; lock.unlock(); if value { throw StoryExportError("EXPORT_CANCELLED") } }
}
// Expo development errors use `reason` (not only `description`). Preserve
// actionable messages and cancellation codes in both debug and release builds.
final class StoryModuleException: Exception, @unchecked Sendable {
  let message: String
  let errorCode: String
  init(_ code: String, _ message: String) { self.message = message; self.errorCode = code; super.init() }
  override var reason: String { message }
  override var code: String { errorCode }
}
public class StoryMediaExportModule: Module {
  private var jobs: [String: ExportCancellation] = [:]
  private let lock = NSLock()
  public func definition() -> ModuleDefinition {
    Name("StoryMediaExport")
    Events("progress")
    AsyncFunction("exportAsync") { (json: String, promise: Promise) in
      do {
        let plan = try JSONDecoder().decode(StoryExportPlan.self, from: Data(json.utf8))
        let token = ExportCancellation()
        self.lock.lock()
        guard self.jobs.isEmpty else { self.lock.unlock(); throw StoryExportError("Başka bir export devam ediyor.") }
        self.jobs[plan.jobId] = token; self.lock.unlock()
        Task.detached(priority: .userInitiated) {
          do {
            let engine = StoryEncoder(plan: plan, token: token) { fraction in self.sendEvent("progress", ["jobId": plan.jobId, "fraction": fraction]) }
            let result = try await engine.run()
            self.finish(plan.jobId); promise.resolve(result)
          } catch { self.finish(plan.jobId); promise.reject(StoryModuleException("STORY_EXPORT", error.localizedDescription)) }
        }
      } catch { promise.reject(StoryModuleException("STORY_EXPORT", error.localizedDescription)) }
    }
    Function("cancel") { (id: String) in self.lock.lock(); let token = self.jobs[id]; self.lock.unlock(); token?.cancel() }
    AsyncFunction("inspectAudioAsync") { (uri: String) in try await StoryAudio.inspect(StoryEncoder.localURL(uri)) }
    AsyncFunction("inspectAsync") { (uri: String) in try await StoryEncoder.inspect(StoryEncoder.localURL(uri)) }
    AsyncFunction("saveToLibraryAsync") { (uri: String, promise: Promise) in
      do {
        let url = try StoryEncoder.localURL(uri)
        guard url.path.hasPrefix(StoryEncoder.outputDirectory.path + "/") else { throw StoryExportError("Yalnızca üretilen Story dosyaları kaydedilebilir.") }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
          guard status == .authorized || status == .limited else { promise.reject(StoryModuleException("PHOTO_PERMISSION", "Galeriye kaydetme izni verilmedi. Ayarlar’dan Fotoğraflar erişimini açabilirsin.")); return }
          var identifier: String?
          PHPhotoLibrary.shared().performChanges({
            let request = PHAssetCreationRequest.forAsset()
            let options = PHAssetResourceCreationOptions(); options.shouldMoveFile = false
            request.addResource(with: url.pathExtension.lowercased() == "mp4" ? .video : .photo, fileURL: url, options: options)
            identifier = request.placeholderForCreatedAsset?.localIdentifier
          }) { success, error in
            if success, let identifier { promise.resolve(identifier) }
            else { promise.reject(StoryModuleException("PHOTO_SAVE", error?.localizedDescription ?? "Galeriye kaydedilemedi. Üretilen dosya korunuyor.")) }
          }
        }
      } catch { promise.reject(StoryModuleException("PHOTO_SAVE", error.localizedDescription)) }
    }
    OnDestroy { self.lock.lock(); let tokens = Array(self.jobs.values); self.lock.unlock(); tokens.forEach { $0.cancel() } }
  }
  private func finish(_ id: String) { lock.lock(); jobs.removeValue(forKey: id); lock.unlock() }
}
