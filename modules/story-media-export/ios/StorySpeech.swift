import Foundation
import Speech
import AVFoundation
import NaturalLanguage

final class StorySpeech {
 private var requestID: UUID?
 private var task:SFSpeechRecognitionTask?
 private var timer:DispatchWorkItem?
 private var finish:((Result<[String:Any],Error>)->Void)?
 static func languages()->[String]{SFSpeechRecognizer.supportedLocales().filter{SFSpeechRecognizer(locale:$0)?.supportsOnDeviceRecognition == true}.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }.sorted()}
 func cancel(){DispatchQueue.main.async{self.complete(.failure(StoryExportError("Altyazı tanıma iptal edildi.")))}}
 private func complete(_ result:Result<[String:Any],Error>){guard let finish else{return};self.finish=nil;requestID=nil;timer?.cancel();timer=nil;task?.cancel();task=nil;finish(result)}
 func transcribe(uri:String,locale:String,consented:Bool,auto:Bool,completion:@escaping(Result<[String:Any],Error>)->Void){
  guard consented else{completion(.failure(StoryExportError("Cihazda konuşma tanıma için açık onay gerekli.")));return}
  DispatchQueue.main.async {
   guard self.finish == nil else{completion(.failure(StoryExportError("Başka bir altyazı işlemi devam ediyor.")));return}
   self.finish=completion
   let id = UUID(); self.requestID = id
   let work=DispatchWorkItem{self.complete(.failure(StoryExportError("Konuşma tanıma zaman aşımına uğradı. Daha kısa bir video dene.")))};self.timer=work;DispatchQueue.main.asyncAfter(deadline:.now()+90,execute:work)
   SFSpeechRecognizer.requestAuthorization{status in DispatchQueue.main.async{
    guard self.requestID == id else{return}
    guard status == .authorized else{self.complete(.failure(StoryExportError("Konuşma tanıma izni verilmedi. Ayarlar’dan izin verebilirsin.")));return}
    Task {do{
     let url=try StoryEncoder.localURL(uri),asset=AVURLAsset(url:url)
     let duration=try await asset.load(.duration).seconds
     guard duration.isFinite,duration>0,duration<=60.1 else{throw StoryExportError("Altyazı için en fazla 60 saniyelik video seç.")}
     guard !(try await asset.loadTracks(withMediaType:.audio)).isEmpty else{await MainActor.run{if self.requestID == id {self.complete(.success(["language":locale,"cues":[],"empty":true]))}};return}
     await MainActor.run{self.recognize(url:url,locale:locale,duration:duration,detect:auto,id:id)}
    }catch{await MainActor.run{if self.requestID == id {self.complete(.failure(error))}}}}
   }}
  }
 }
 private func recognize(url:URL,locale:String,duration:Double,detect:Bool,id:UUID){
  guard requestID == id else{return}
  guard let recognizer=SFSpeechRecognizer(locale:Locale(identifier:locale)),recognizer.supportsOnDeviceRecognition,recognizer.isAvailable else{complete(.failure(StoryExportError("Bu cihazda seçili dil için çevrimdışı konuşma tanıma hazır değil. Ses sunucuya gönderilmedi.")));return}
  let request=SFSpeechURLRecognitionRequest(url:url);request.requiresOnDeviceRecognition=true;request.shouldReportPartialResults=false;request.taskHint = .dictation
  task=recognizer.recognitionTask(with:request){result,error in DispatchQueue.main.async{
   guard self.requestID == id else{return}
   if let result,result.isFinal{
    if detect {
     let language=NLLanguageRecognizer.dominantLanguage(for:result.bestTranscription.formattedString)?.rawValue
     if let language,language != Locale(identifier:locale).language.languageCode?.identifier,
       let candidate=Self.languages().first(where:{$0.hasPrefix(language+"-")||$0.hasPrefix(language+"_")}) {
       let nextID = UUID(); self.requestID = nextID
       self.task?.cancel();self.task=nil;self.recognize(url:url,locale:candidate,duration:duration,detect:false,id:nextID);return
     }
    }
    var cues:[[String:Any]]=[],words:[String]=[];var start=0.0,end=0.0
    func flush(){guard !words.isEmpty else{return};cues.append(["id":"caption-\(cues.count)","text":words.joined(separator:" "),"startMs":Int(max(start,Double(cues.last?["endMs"] as? Int ?? 0)/1000)*1000),"endMs":Int(min(duration,max(start+0.2,end))*1000)]);words=[]}
    for segment in result.bestTranscription.segments {
     if !words.isEmpty&&(segment.timestamp-end>0.6||words.joined(separator:" ").count+segment.substring.count>60||segment.timestamp-start>3.5){flush()}
     if words.isEmpty{start=segment.timestamp}
     words.append(segment.substring);end=segment.timestamp+segment.duration
    };flush()
    let usable = cues.filter { ($0["endMs"] as? Int ?? 0) > ($0["startMs"] as? Int ?? 0) }
    self.complete(.success(["language":locale,"cues":Array(usable.prefix(80)),"empty":usable.isEmpty]))
   }else if let error {self.complete(.failure(StoryExportError("Konuşma çözümlenemedi: \(error.localizedDescription)")))}
  }}
 }
}
