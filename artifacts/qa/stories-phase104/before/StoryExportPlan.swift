import Foundation
import CoreGraphics

struct StoryPlacement: Decodable {
  let x: Double; let y: Double; let scale: Double; let rotation: Double
}
struct StoryExportLayer: Decodable {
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
struct StoryExportPlan: Decodable {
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
