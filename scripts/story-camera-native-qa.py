#!/usr/bin/env python3
"""Camera effects through the production StoryEncoder, generated media only.
Requires macOS, Xcode CLI and ffmpeg. All fixture/output files live under /tmp.
"""
import array
import json
import math
import pathlib
import subprocess
import tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path(tempfile.mkdtemp(prefix='duyona-camera-native-', dir='/tmp'))
def run(*args):
    result = subprocess.run(args, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode() + '\nFixtures: ' + str(OUT))
    return result.stdout
run('ffmpeg','-v','error','-y','-f','lavfi','-i',"nullsrc=s=320x568:r=30:d=4,geq=lum='16+N*1.5':cb=128:cr=128",'-f','lavfi','-i',r'aevalsrc=if(lt(t\,2)\,0.125*sin(2*PI*440*t)\,0.125*sin(2*PI*880*t)):d=4:s=44100','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',str(OUT/'source.mp4'))
module = (ROOT/'modules/story-media-export/ios/StoryMediaExportModule.swift').read_text()
(OUT/'Stubs.swift').write_text('import Foundation\n'+module[module.index('struct StoryExportError'):module.index('// Expo development')])
encoder=(ROOT/'modules/story-media-export/ios/StoryEncoder.swift').read_text()
a,b=encoder.index('  static var outputDirectory: URL {'),encoder.index('\n  init(plan:')
(OUT/'Encoder.swift').write_text(encoder[:a]+'  static var outputDirectory: URL { URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("output", isDirectory:true) }'+encoder[b:])
(OUT/'QA.swift').write_text(r'''
import Foundation
import AVFoundation
@main struct CameraQA {
 static func main() async throws {
  let root=URL(fileURLWithPath:CommandLine.arguments[1])
  for (name,mode,speed) in [("normal","video",1.0),("slow","video",0.5),("fast","video",2.0),("boomerang","boomerang",1.0)] {
   let json:[String:Any] = ["jobId":name,"mime":"video/mp4","sourceUri":root.appendingPathComponent("source.mp4").absoluteString,"transform":["x":0.5,"y":0.5,"scale":1,"rotation":0],"muted":mode=="boomerang","originalVolume":1,"durationMs":4000,"maxBytes":31457280,"layers":[],"cameraEffect":["mode":mode,"speed":speed]]
   let plan=try JSONDecoder().decode(StoryExportPlan.self,from:JSONSerialization.data(withJSONObject:json))
   var last=0.0
   let result=try await StoryEncoder(plan:plan,token:ExportCancellation(),progress:{p in precondition(p>=last);last=p}).run()
   precondition(last==1)
   try JSONSerialization.data(withJSONObject:result,options:[.sortedKeys,.prettyPrinted]).write(to:root.appendingPathComponent(name+".json"))
  }
  do { try StoryCameraEffect(mode:"boomerang",speed:2).validate();fatalError("invalid boom speed") } catch is StoryExportError { }
  do { try StoryCameraEffect(mode:"video",speed:4).validate();fatalError("invalid speed") } catch is StoryExportError { }
 }
}
''')
run('xcrun','swiftc','-parse-as-library','-module-cache-path',str(OUT/'cache'),str(OUT/'Stubs.swift'),str(ROOT/'modules/story-media-export/ios/StoryExportPlan.swift'),str(ROOT/'modules/story-media-export/ios/StoryFilters.swift'),str(OUT/'Encoder.swift'),str(OUT/'QA.swift'),'-o',str(OUT/'camera-qa'))
run(str(OUT/'camera-qa'),str(OUT))
def magnitude(uri, start, frequency):
    data=run('ffmpeg','-v','error','-ss',str(start),'-i',uri,'-t','0.35','-vn','-af','pan=mono|c0=c0','-f','f32le','-ar','16000','-')
    values=array.array('f',data)
    assert values, 'no decoded samples'
    re=sum(v*math.cos(2*math.pi*frequency*i/16000) for i,v in enumerate(values))
    im=sum(v*math.sin(2*math.pi*frequency*i/16000) for i,v in enumerate(values))
    return 2*math.hypot(re,im)/len(values)
results={}
for name, duration, speed in [('normal',4000,1),('slow',8000,.5),('fast',2000,2),('boomerang',118/30*1000,1)]:
    metadata=json.loads((OUT/f'{name}.json').read_text())
    assert abs(metadata['durationMs']-duration)<50, (name,metadata)
    assert metadata['width']==1080 and metadata['height']==1920 and abs(metadata['frameRate']-30)<.1
    assert abs(metadata['videoStartMs'])<5
    assert metadata['hasAudio']==(name!='boomerang')
    if name!='boomerang':
        assert abs(metadata['audioStartMs'])<50 and metadata['audioCodec']=='aac'
        # Markers must move with the video while their audible pitch stays unchanged.
        first=magnitude(metadata['uri'],.5/speed,440)
        last=magnitude(metadata['uri'],2.5/speed,880)
        assert first>.07 and last>.07,(name,'pitch or sync',first,last)
        assert magnitude(metadata['uri'],.5/speed,880)<.01
        metadata['firstMarker440Hz']=first;metadata['lastMarker880Hz']=last
    frames=run('ffmpeg','-v','error','-i',metadata['uri'],'-an','-vf','scale=1:1,format=gray','-f','rawvideo','-')
    if name=='boomerang':
        assert len(frames)==118,(name,len(frames))
        assert frames[50]>frames[10]+45 and frames[70]>frames[110]+45
        errors=[abs(frames[i]-frames[118-i]) for i in range(1,59)]
        assert max(errors)<5,('reverse sequence differs',max(errors))
        metadata['maxReverseLumaError']=max(errors)
    else:
        assert abs(len(frames)-duration/1000*30)<=1,(name,len(frames))
        assert frames[-2]>frames[1]+100
    metadata['decodedFrames']=len(frames);results[name]=metadata
(OUT/'verified.json').write_text(json.dumps(results,indent=2))
print(f'PASS: 4 real camera MP4s; 0.5x/1x/2x durations, 30 fps, pitch/sync markers, forward/reverse Boomerang frames, muted Boomerang and capability validation.\nResults: {OUT}/verified.json')
