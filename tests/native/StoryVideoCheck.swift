import Foundation
final class NativeProgressRecorder: @unchecked Sendable {
  private let lock = NSLock()
  private var values: [Double] = []
  func add(_ value: Double) { lock.lock(); values.append(value); lock.unlock() }
  func snapshot() -> [Double] { lock.lock(); defer { lock.unlock() }; return values }
}
@main struct NativeVideoCheck {
  static func main() async {
    do {
      let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
      let config = try JSONSerialization.jsonObject(with: data) as! [String: Any]
      let token = StoryVideoCancellation()
      if config["preCancel"] as? Bool == true { token.cancel() }
      let recorder = NativeProgressRecorder()
      var result = try await StoryVideoEngine.export(config,token: token,progress: { value in recorder.add(value); if config["cancelDuring"] as? Bool == true && value > 0.1 { token.cancel() } })
      result["testProgress"] = recorder.snapshot()
      let json = try JSONSerialization.data(withJSONObject: result,options: [.sortedKeys])
      print(String(data:json,encoding:.utf8)!)
    } catch { fputs("\(error.localizedDescription)\n",stderr); exit(1) }
  }
}
