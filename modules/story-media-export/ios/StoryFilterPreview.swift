import ExpoModulesCore
import ExpoCamera
import AVFoundation
import MetalKit
import CoreImage

final class StoryFilterPreview: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
 let onState = EventDispatcher()
 let onClock = EventDispatcher()
 private var clockToken: Any?
 private lazy var commandQueue=metal.device?.makeCommandQueue()
 private let player = AVPlayer()
 private let videoLayer = AVPlayerLayer()
 private let metal = MTKView(frame:.zero,device:MTLCreateSystemDefaultDevice())
 private lazy var ci = CIContext(mtlDevice:metal.device!,options:[.cacheIntermediates:false])
 private var output: AVCaptureVideoDataOutput?
 private weak var camera: CameraView?
 private var status: NSKeyValueObservation?
 private var loop: NSObjectProtocol?
 private var background: NSObjectProtocol?
 private var source = ""
 private var parameters: StoryFilterParameters?
 private let filterLock=NSLock()
 private var isCamera=false
 private var attaching=false
 private var sentThumbnail=false
 private var stopped=false
 private var restartToken=0
 required init(appContext:AppContext?){
  super.init(appContext:appContext)
  videoLayer.player=player;videoLayer.videoGravity = .resize;layer.addSublayer(videoLayer)
  metal.framebufferOnly=false;metal.isPaused=true;metal.enableSetNeedsDisplay=false;metal.autoResizeDrawable=true;metal.isHidden=true;addSubview(metal)
  clockToken=player.addPeriodicTimeObserver(forInterval:CMTime(seconds:0.1,preferredTimescale:600),queue:.main){[weak self] time in self?.onClock(["time":time.seconds.isFinite ? time.seconds : 0,"playing":self?.player.timeControlStatus == .playing])}
  background=NotificationCenter.default.addObserver(forName:UIApplication.didEnterBackgroundNotification,object:nil,queue:.main){[weak self] _ in self?.player.pause()}
 }
 override func layoutSubviews(){super.layoutSubviews();videoLayer.frame=bounds;metal.frame=bounds}
 func setSource(_ uri:String){
  guard uri != source else{return};source=uri
  if let loop {NotificationCenter.default.removeObserver(loop)}
  guard let url=URL(string:uri),url.isFileURL else{return}
  let item=AVPlayerItem(url:url);player.replaceCurrentItem(with:item);applyVideoFilter()
  status=item.observe(\.status,options:[.initial,.new]){[weak self] item,_ in DispatchQueue.main.async{self?.onState(["ready":item.status == .readyToPlay,"error":item.status == .failed,"playing":self?.player.rate != 0])}}
  loop=NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main){[weak self] _ in self?.player.seek(to:.zero);if self?.stopped == false{self?.player.play()}}
  if !stopped {player.play()}
 }
 func setFilter(_ json:String){do{let p=try StoryFilterParameters.decode(json);filterLock.lock();parameters=p;filterLock.unlock();applyVideoFilter()}catch{onState(["ready":false,"error":true,"playing":false])}}
 private func applyVideoFilter(){
  guard let item=player.currentItem,let p=parameters else{return}
  item.videoComposition=AVVideoComposition(asset:item.asset,applyingCIFiltersWithHandler:{request in request.finish(with:p.apply(request.sourceImage),context:nil)})
  if player.rate == 0 {
   // Refresh the displayed frame when the editor changes a paused video's look.
   let time=player.currentTime()
   if time.isValid && time.seconds.isFinite { player.seek(to:time,toleranceBefore:.zero,toleranceAfter:.zero) }
  }
 }
 func setPaused(_ value:Bool){stopped=value;if value{player.pause()}else if window != nil{player.play()};onState(["ready":player.currentItem?.status == .readyToPlay,"error":player.currentItem?.status == .failed,"playing":player.rate != 0])}
 func setVolume(_ value:Double){player.volume=Float(max(0,min(1,value)))}
 func seek(_ seconds: Double) {
  guard seconds.isFinite, seconds >= 0 else { return }
  player.seek(to: CMTime(seconds: seconds, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
 }
 func restart(_ token:Int){guard token != restartToken else{return};restartToken=token;player.seek(to:.zero,toleranceBefore:.zero,toleranceAfter:.zero){[weak self] _ in if self?.stopped == false {self?.player.play()}}}
 func setMuted(_ value:Bool){player.isMuted=value}
 func setCamera(_ value:Bool){isCamera=value;metal.isHidden = !value;videoLayer.isHidden=value;if value{attachCamera()}else{detachCamera()}}
 override func didMoveToWindow(){super.didMoveToWindow();if window == nil{player.pause();detachCamera()}else if isCamera{attachCamera()}else if !stopped{player.play()}}
 private func attachCamera(){
  guard camera == nil,!attaching,let window else{return}
  func find(_ view:UIView)->CameraView?{if let c=view as? CameraView,c.window != nil{return c};for v in view.subviews{if let c=find(v){return c}};return nil}
  guard let target=find(window),let session=target.session else { DispatchQueue.main.asyncAfter(deadline:.now()+0.2){[weak self] in if self?.window != nil{self?.attachCamera()}};return }
  guard metal.device != nil else{onState(["error":true,"ready":false]);return}
  attaching=true;camera=target
  target.sessionQueue.async{[weak self,weak target] in
   guard let self,let target else{return};let data=AVCaptureVideoDataOutput();data.alwaysDiscardsLateVideoFrames=true;data.videoSettings=[kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA]
   session.beginConfiguration()
   guard session.canAddOutput(data) else{session.commitConfiguration();DispatchQueue.main.async{self.attaching=false;self.onState(["error":true,"ready":false])};return}
   session.addOutput(data);let c=data.connection(with:.video);if c?.isVideoOrientationSupported == true{c?.videoOrientation = .portrait}
   let front=(session.inputs.compactMap{$0 as? AVCaptureDeviceInput}.first?.device.position == .front)
   if c?.isVideoMirroringSupported == true{c?.automaticallyAdjustsVideoMirroring=false;c?.isVideoMirrored=front}
   data.setSampleBufferDelegate(self,queue:DispatchQueue(label:"story.camera.filter",qos:.userInteractive));self.output=data;session.commitConfiguration()
   DispatchQueue.main.async{self.attaching=false;if self.window == nil || !self.isCamera{self.detachCamera()}}
   _=target
  }
 }
 private func detachCamera(){guard let target=camera,let data=output else{return};output=nil;camera=nil;target.sessionQueue.async{data.setSampleBufferDelegate(nil,queue:nil);target.session.beginConfiguration();target.session.removeOutput(data);target.session.commitConfiguration()}}
 func captureOutput(_ output:AVCaptureOutput,didOutput sampleBuffer:CMSampleBuffer,from connection:AVCaptureConnection){
  guard let buffer=CMSampleBufferGetImageBuffer(sampleBuffer) else{return}
  filterLock.lock();let p=parameters;filterLock.unlock()
  let original=CIImage(cvPixelBuffer:buffer)
  if !sentThumbnail {sentThumbnail=true;if let uri=try? StoryFilterParameters.thumbnail(original){DispatchQueue.main.async{self.onState(["ready":true,"error":false,"playing":true,"thumbnailUri":uri])}}}
  let image=p?.apply(original) ?? original
  DispatchQueue.main.sync{
   guard self.window != nil,!self.metal.isHidden,let drawable=self.metal.currentDrawable,let queue=self.commandQueue,let command=queue.makeCommandBuffer() else{return}
   let size=self.metal.drawableSize,scale=max(size.width/image.extent.width,size.height/image.extent.height)
   let fitted=image.transformed(by:CGAffineTransform(scaleX:scale,y:scale)).transformed(by:CGAffineTransform(translationX:(size.width-image.extent.width*scale)/2,y:(size.height-image.extent.height*scale)/2))
   self.ci.render(fitted,to:drawable.texture,commandBuffer:command,bounds:CGRect(origin:.zero,size:size),colorSpace:CGColorSpace(name:CGColorSpace.sRGB)!)
   command.present(drawable);command.commit()
  }
 }
 deinit{player.pause();if let clockToken{player.removeTimeObserver(clockToken)};if let loop{NotificationCenter.default.removeObserver(loop)};if let background{NotificationCenter.default.removeObserver(background)}}
}
