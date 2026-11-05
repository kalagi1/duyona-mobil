import CoreImage
import CryptoKit
import ImageIO
import AVFoundation

struct StoryFilterParameters: Codable {
 let brightness: Double; let contrast: Double; let saturation: Double; let temperature: Double; let sharpness: Double
 func validate() throws {
  guard brightness.isFinite, contrast.isFinite, saturation.isFinite, temperature.isFinite, sharpness.isFinite,
   (-0.5...0.5).contains(brightness), (0.3...2).contains(contrast), (0...3).contains(saturation), (-1...1).contains(temperature), (0...1).contains(sharpness) else { throw StoryExportError("Geçersiz filtre parametresi.") }
 }
 static func decode(_ json: String) throws -> StoryFilterParameters { let result = try JSONDecoder().decode(Self.self, from: Data(json.utf8)); try result.validate(); return result }
 func apply(_ source: CIImage) -> CIImage {
  let extent = source.extent
  var image = source
  if brightness != 0 || contrast != 1 || saturation != 1 { image = image.applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: brightness,kCIInputContrastKey: contrast,kCIInputSaturationKey:saturation]) }
  if temperature != 0 { image = image.applyingFilter("CITemperatureAndTint", parameters: ["inputNeutral": CIVector(x:6500,y:0), "inputTargetNeutral": CIVector(x:6500-temperature*2000,y:0)]) }
  if sharpness > 0 { image = image.clampedToExtent().applyingFilter("CISharpenLuminance", parameters: [kCIInputSharpnessKey:sharpness*1.2]).cropped(to:extent) }
  return image.cropped(to:extent)
 }
 static func thumbnail(_ image: CIImage) throws -> String {
  let dir=FileManager.default.urls(for:.cachesDirectory,in:.userDomainMask)[0].appendingPathComponent("story-filter-thumbnails")
  try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
  let url=dir.appendingPathComponent(UUID().uuidString).appendingPathExtension("png")
  let ratio=min(1,256/max(image.extent.width,image.extent.height)),small=image.transformed(by:CGAffineTransform(scaleX:ratio,y:ratio))
  try CIContext(options:[.cacheIntermediates:false]).writePNGRepresentation(of:small,to:url,format:.RGBA8,colorSpace:CGColorSpace(name:CGColorSpace.sRGB)!)
  let files=(try? FileManager.default.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.creationDateKey])) ?? []
  for file in files.sorted(by:{ ((try? $0.resourceValues(forKeys:[.creationDateKey]).creationDate) ?? .distantPast) > ((try? $1.resourceValues(forKeys:[.creationDateKey]).creationDate) ?? .distantPast) }).dropFirst(32){try? FileManager.default.removeItem(at:file)}
  return url.absoluteString
 }
 static func videoThumbnail(_ uri:String) async throws -> String {
  let asset=AVURLAsset(url:try StoryEncoder.localURL(uri)),generator=AVAssetImageGenerator(asset:asset)
  generator.appliesPreferredTrackTransform=true;generator.maximumSize=CGSize(width:256,height:256)
  let result=try await generator.image(at:.zero)
  return try thumbnail(CIImage(cgImage:result.image))
 }
 static func photo(uri: String, json: String) throws -> String {
  let filter = try decode(json), url = try StoryEncoder.localURL(uri)
  let modified = try url.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate?.timeIntervalSince1970 ?? 0
  let key = SHA256.hash(data:Data((uri+String(modified)+json).utf8)).map{String(format:"%02x",$0)}.joined()
  let dir = FileManager.default.urls(for:.cachesDirectory,in:.userDomainMask)[0].appendingPathComponent("story-filters-v1")
  try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
  let output=dir.appendingPathComponent(key).appendingPathExtension("png")
  if FileManager.default.fileExists(atPath:output.path) { return output.absoluteString }
  guard let src=CGImageSourceCreateWithURL(url as CFURL,nil), let cg=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:3840] as CFDictionary) else { throw StoryExportError("Filtre kaynağı okunamadı.") }
  let context=CIContext(options:[.cacheIntermediates:false]), space=CGColorSpace(name:CGColorSpace.sRGB)!
  try context.writePNGRepresentation(of:filter.apply(CIImage(cgImage:cg)),to:output,format:.RGBA8,colorSpace:space)
  let files=(try? FileManager.default.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.contentModificationDateKey,.fileSizeKey])) ?? []
  let ordered=files.sorted{ ((try? $0.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate) ?? .distantPast) > ((try? $1.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }
  var total=0
  for (index,file) in ordered.enumerated(){total += (try? file.resourceValues(forKeys:[.fileSizeKey]).fileSize) ?? 0;if file != output && (index >= 64 || total > 536_870_912){try? FileManager.default.removeItem(at:file)}}
  return output.absoluteString
 }
}
