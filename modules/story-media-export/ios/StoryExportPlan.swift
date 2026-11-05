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
struct StoryExportPlan: Decodable {
  let jobId: String
  let mime: String
  let sourceUri: String?
  let sourceWidth: Double?
  let sourceHeight: Double?
  let transform: StoryPlacement?
  let muted: Bool
  let durationMs: Double
  let maxBytes: Int
  let layers: [StoryExportLayer]
}
