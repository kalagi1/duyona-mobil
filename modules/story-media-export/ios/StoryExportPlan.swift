import Foundation
import CoreGraphics

struct StoryPlacement: Decodable {
  let x: Double; let y: Double; let scale: Double; let rotation: Double
}
struct StoryLayerAnimation: Decodable {
  let enter: String
  let exit: String
  let startMs: Double
  let endMs: Double?

  func frame(_ timeMs: Double, durationMs: Double) -> (opacity: Double, offset: Double)? {
    let end = min(endMs ?? durationMs, durationMs)
    let length = min(350, (end - startMs) / 2)
    guard length > 0, timeMs >= startMs, timeMs < end else { return nil }
    let leading = 1 - min(1, (timeMs - startMs) / length)
    let trailing = 1 - min(1, (end - timeMs) / length)
    return (1 - max(enter == "fade" ? leading : 0, exit == "fade" ? trailing : 0),
            0.04 * ((enter == "slide" ? leading : 0) - (exit == "slide" ? trailing : 0)))
  }
}
struct StoryExportLayer: Decodable {
  let startMs:Double?;let endMs:Double?
  let animation: StoryLayerAnimation?
  let kind: String
  let uri: String
  let width: Double?
  let height: Double?
  let transform: StoryPlacement?
}
struct StoryMusicTrack: Decodable { let uri: String }
struct StoryMusicRights: Decodable { let basis: String; let confirmedAt: Double; let version: Int }
struct StoryMusic: Decodable {
  let track: StoryMusicTrack
  let startMs: Double; let endMs: Double; let volume: Double
  let rights: StoryMusicRights
}
struct StoryCameraEffect: Decodable {
  let mode: String; let speed: Double
  func validate() throws {
    guard ["video", "boomerang"].contains(mode), [0.5, 1.0, 2.0].contains(speed), mode != "boomerang" || speed == 1 else { throw StoryExportError("Geçersiz kamera efekti.") }
  }
}
struct StoryExportPlan: Decodable {
  let coverTimeMs: Double?
  let cameraEffect: StoryCameraEffect?
  let filter: StoryFilterParameters?
  let jobId: String
  let mime: String
  let sourceUri: String?
  let sourceWidth: Double?
  let sourceHeight: Double?
  let transform: StoryPlacement?
  let music: StoryMusic?
  let originalVolume: Double?
  let muted: Bool
  let durationMs: Double
  let maxBytes: Int
  let layers: [StoryExportLayer]
}
