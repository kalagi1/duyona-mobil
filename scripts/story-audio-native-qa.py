#!/usr/bin/env python3
"""Real AVFoundation encoder QA on macOS; generated tones only, no device/account data.
Requires the installed Xcode CLI and ffmpeg. Writes all fixtures/results under /tmp.
The only change to the compiled test copy is its output directory.
"""
import array
import json
import math
import os
import pathlib
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
REUSE = os.environ.get('DUYONA_AUDIO_QA_REUSE')
OUT = pathlib.Path(REUSE) if REUSE else pathlib.Path(tempfile.mkdtemp(prefix='duyona-story-audio-', dir='/tmp'))

def run(*args):
    return subprocess.run(args, check=True, capture_output=True)

def ff(*args):
    return run('ffmpeg', '-v', 'error', '-y', *args)

if not REUSE:
    ff('-f', 'lavfi', '-i', 'color=c=0xB55239:s=1080x1920', '-frames:v', '1', str(OUT/'snapshot.jpg'))
    ff('-f', 'lavfi', '-i', 'color=c=black@0:s=1080x1920,format=rgba', '-frames:v', '1', str(OUT/'overlay.png'))
    # Distinct frequencies before/inside/after the chosen range catch wrong trimming.
    ff('-f', 'lavfi', '-i', r'aevalsrc=if(lt(t\,2)\,0.125*sin(2*PI*660*t)\,if(lt(t\,5)\,0.125*sin(2*PI*880*t)\,0.125*sin(2*PI*1320*t))):d=8:s=44100', '-c:a', 'pcm_s16le', str(OUT/'music.wav'))
    ff('-i', str(OUT/'music.wav'), '-c:a', 'libmp3lame', str(OUT/'music.mp3'))
    ff('-i', str(OUT/'music.wav'), '-c:a', 'aac', str(OUT/'music.m4a'))
    ff('-f', 'lavfi', '-i', 'testsrc2=s=320x568:r=30:d=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4:sample_rate=44100', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', str(OUT/'source.mp4'))
    module = (ROOT/'modules/story-media-export/ios/StoryMediaExportModule.swift').read_text()
    (OUT/'Stubs.swift').write_text('import Foundation\n'+module[module.index('struct StoryExportError'):module.index('// Expo development')])
    encoder = (ROOT/'modules/story-media-export/ios/StoryEncoder.swift').read_text()
    start, end = encoder.index('  static var outputDirectory: URL {'), encoder.index('\n  init(plan:')
    (OUT/'StoryEncoder.swift').write_text(encoder[:start]+'  static var outputDirectory: URL { URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent("output", isDirectory: true) }'+encoder[end:])
    (OUT/'QA.swift').write_text(r'''
    import Foundation
    import AVFoundation
    @main struct AudioQA {
     static func main() async throws {
      let root = URL(fileURLWithPath:CommandLine.arguments[1])
      let inspected = try await StoryAudio.inspect(root.appendingPathComponent("music.wav"))
      guard let waveform = inspected["waveform"] as? [Double], waveform.count == 80, waveform.min()! > 0.1 else { fatalError("real waveform") }
      let scenarios: [(String,Bool,Double,Double,Bool)] = [("photo",false,0,0.5,true),("photo-mp3",false,0,0.5,true),("photo-m4a",false,0,0.5,true),("mix",true,0.25,0.5,true),("muted-video",true,0,0.5,true),("original-only",true,0.5,0,false),("zero-gains",true,0,0,true)]
      for (name,video,originalVolume,musicVolume,includeMusic) in scenarios {
       var json:[String:Any] = ["jobId":name,"mime":"video/mp4","muted":false,"originalVolume":originalVolume,"durationMs":video ? 4000:3000,"maxBytes":31457280,"layers":[["kind":"image","uri":root.appendingPathComponent(video ? "overlay.png":"snapshot.jpg").absoluteString]]]
       if video { json["sourceUri"]=root.appendingPathComponent("source.mp4").absoluteString;json["transform"]=["x":0.5,"y":0.5,"scale":1,"rotation":0] }
       let musicName = name.hasSuffix("-mp3") ? "music.mp3" : name.hasSuffix("-m4a") ? "music.m4a" : "music.wav"
       if includeMusic { json["music"]=["track":["uri":root.appendingPathComponent(musicName).absoluteString],"startMs":2000,"endMs":5000,"volume":musicVolume,"rights":["basis":"owner","confirmedAt":1,"version":1]] }
       let plan = try JSONDecoder().decode(StoryExportPlan.self,from:JSONSerialization.data(withJSONObject:json))
       let result = try await StoryEncoder(plan:plan,token:ExportCancellation(),progress:{_ in}).run()
       try JSONSerialization.data(withJSONObject:result,options:[.prettyPrinted,.sortedKeys]).write(to:root.appendingPathComponent(name+".json"))
      }
      for format in ["mp3","m4a"] {
       _ = try await StoryAudio.inspect(root.appendingPathComponent("music."+format))
       let json:[String:Any] = ["track":["uri":root.appendingPathComponent("music."+format).absoluteString],"startMs":0,"endMs":1000,"volume":0.5,"rights":["basis":"owner","confirmedAt":1,"version":1]]
       let music=try JSONDecoder().decode(StoryMusic.self,from:JSONSerialization.data(withJSONObject:json))
       _=try await StoryAudio.mix(source:nil,music:music,duration:CMTime(seconds:1,preferredTimescale:600),originalVolume:0)
      }
      for range in [(-1.0,3000.0),(2000,9500),(2000,2001)] {
       let json:[String:Any] = ["track":["uri":root.appendingPathComponent("music.wav").absoluteString],"startMs":range.0,"endMs":range.1,"volume":0.5,"rights":["basis":"owner","confirmedAt":1,"version":1]]
       let music=try JSONDecoder().decode(StoryMusic.self,from:JSONSerialization.data(withJSONObject:json))
       do { _=try await StoryAudio.mix(source:nil,music:music,duration:CMTime(seconds:3,preferredTimescale:600),originalVolume:0);fatalError("invalid range accepted") } catch is StoryExportError { }
      }
      let token=ExportCancellation();token.cancel()
      do { try token.check();fatalError("cancel ignored") } catch is StoryExportError { }
     }
    }
    ''')
    swift_sources = ['StoryExportPlan.swift', 'StoryFilters.swift']
    run('xcrun', 'swiftc', '-parse-as-library', '-module-cache-path', str(OUT/'swift-cache'), str(OUT/'Stubs.swift'), *[str(ROOT/'modules/story-media-export/ios'/s) for s in swift_sources], str(OUT/'StoryEncoder.swift'), str(OUT/'QA.swift'), '-o', str(OUT/'audio-qa'))
    try:
        run(str(OUT/'audio-qa'), str(OUT))
    except subprocess.CalledProcessError as exc:
        raise SystemExit(f'Native runtime failed: {exc.stderr.decode()}\nFixtures: {OUT}')

def amplitudes(uri, start, duration=0.5):
    pcm = run('ffmpeg', '-v', 'error', '-ss', str(start), '-i', uri, '-t', str(duration), '-vn', '-af', 'pan=mono|c0=c0', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-').stdout
    values = array.array('f', pcm)
    if not values:  # An audio track ending before the video tail represents silence.
        return {f:0.0 for f in (440,660,880,1320)}
    def magnitude(frequency):
        real = sum(v * math.cos(2*math.pi*frequency*i/16000) for i,v in enumerate(values))
        imag = sum(v * math.sin(2*math.pi*frequency*i/16000) for i,v in enumerate(values))
        return 2*math.hypot(real,imag)/len(values)
    return {f:magnitude(f) for f in (440,660,880,1320)}

results = {}
for name in ('photo','photo-mp3','photo-m4a','mix','muted-video','original-only','zero-gains'):
    metadata = json.loads((OUT/f'{name}.json').read_text())
    assert metadata['width']==1080 and metadata['height']==1920 and metadata['codec']=='h264'
    assert abs(metadata['durationMs'] - (3000 if name.startswith('photo') else 4000)) < 50
    assert abs(metadata['videoStartMs']) < 5
    assert metadata['hasAudio'] == (name!='zero-gains')
    if name!='zero-gains':
        assert metadata['audioCodec']=='aac' and abs(metadata['audioStartMs']) < 50
        amp = amplitudes(metadata['uri'], 0.5)
        assert amp[660] < .003 and amp[1320] < .003, (name, 'wrong music section', amp)
        if name in ('photo','photo-mp3','photo-m4a','mix','muted-video'):
            assert .05 < amp[880] < .075, (name,'music gain',amp)
        else:
            assert amp[880] < .003
        if name=='mix':
            assert .022 < amp[440] < .04, (name,'original gain',amp)
        if name=='original-only':
            assert .05 < amp[440] < .075, (name,'original gain',amp)
        if name in ('photo','photo-mp3','photo-m4a','muted-video'):
            assert amp[440] < .003
        if name in ('mix','muted-video'):
            tail = amplitudes(metadata['uri'], 3.4)
            assert tail[880] < .003, (name,'trim end must be silent',tail)
        metadata['measuredAmplitudes'] = amp
    results[name] = metadata
(OUT/'verified.json').write_text(json.dumps(results,indent=2))
print(f'PASS: 7 real H.264/AAC exports (WAV/MP3/M4A inputs), waveform, trim frequencies, independent gains, trailing silence, timestamps, invalid ranges and cancellation.\nResults: {OUT}/verified.json')
