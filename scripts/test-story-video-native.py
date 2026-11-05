#!/usr/bin/env python3
"""Real AVFoundation export checks on macOS. Does not verify Expo/iOS/Android UI.
Requires Xcode CLI tools, ffmpeg/ffprobe and Pillow; writes only to a private temp dir.
"""
import argparse
import shutil
import hashlib
import json
import subprocess
import tempfile
import time
from pathlib import Path
from PIL import Image, ImageChops, ImageStat, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
def run(args, **kwargs):
    return subprocess.run([str(a) for a in args], capture_output=True, text=True, timeout=90, **kwargs)
def checked(args):
    r = run(args)
    if r.returncode:
        raise RuntimeError(r.stderr[-5000:])
    return r.stdout

def main():
    parser=argparse.ArgumentParser();parser.add_argument("--artifacts",type=Path);args=parser.parse_args()
    checks = []
    with tempfile.TemporaryDirectory(prefix='duyona-video-native-') as directory:
        d = Path(directory)
        checked(['xcrun','swiftc','-swift-version','5','-module-cache-path',d/'cache','-parse-as-library',ROOT/'modules/duyona-story-video/ios/StoryVideoEngine.swift',ROOT/'tests/native/StoryVideoCheck.swift','-o',d/'export'])
        checked(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=320x240:rate=30:duration=4','-f','lavfi','-i','sine=frequency=600:sample_rate=48000:duration=4','-c:v','libx264','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-shortest',d/'source.mp4'])
        original_hash = hashlib.sha256((d/'source.mp4').read_bytes()).hexdigest()
        image = Image.new('RGBA',(1080,1920));ImageDraw.Draw(image).rectangle((100,100,300,300),fill=(0,255,0,255));image.save(d/'overlay.png')
        base = {'sourceUri':(d/'source.mp4').as_uri(),'startMs':1000,'endMs':2200,'coverTimeMs':400,'width':1080,'height':1920,'fps':30,'bitrate':8000000,'geometry':{'width':2560,'height':1920,'left':-740,'top':0},'transform':{'x':0,'y':0,'scale':1,'rotation':0},'backgroundRGBA':[.09,.08,.07,1],'overlayUri':(d/'overlay.png').as_uri(),'blur':False,'visible':True,'muted':False,'timeoutMs':30000}
        def export(name, patch=None, expected_error=None):
            config={**base,**(patch or {}),'outputUri':(d/(name+'.mp4')).as_uri(),'coverUri':(d/(name+'.jpg')).as_uri()}
            (d/'config.json').write_text(json.dumps(config));started=time.monotonic();result=run([d/'export',d/'config.json']);elapsed=time.monotonic()-started
            if expected_error is not None:
                assert result.returncode != 0, name+' unexpectedly succeeded'
                assert not expected_error or expected_error in result.stderr, result.stderr
                assert not (d/(name+'.mp4')).exists() and not (d/(name+'.jpg')).exists(),name+' leaked output'
                checks.append({'scenario':name,'passed':True,'error':result.stderr.strip()});return None
            assert result.returncode == 0,result.stderr
            metadata=json.loads(result.stdout)
            progress=metadata.pop('testProgress');assert len(progress)>1 and progress[-1]==1 and all(a<=b for a,b in zip(progress,progress[1:])),progress
            assert metadata['width']==1080 and metadata['height']==1920
            assert abs(metadata['durationMs']-1200)<50,metadata
            assert metadata['codec']=='avc1' and abs(metadata['fps']-30)<.1
            assert Image.open(d/(name+'.jpg')).size==(1080,1920)
            checks.append({'scenario':name,'passed':True,'metadata':metadata,'elapsedSeconds':elapsed,'nativeProgressSamples':len(progress)});return metadata
        metadata=export('trim-audio-overlay')
        assert metadata['hasAudio'] and metadata['audioCodec']=='aac'
        checked(['ffmpeg','-v','error','-i',d/'trim-audio-overlay.mp4','-frames:v','1',d/'first.png'])
        checked(['ffmpeg','-v','error','-ss','1','-i',d/'source.mp4','-vf','scale=2560:1920,crop=1080:1920:740:0','-frames:v','1',d/'reference.png'])
        frame=Image.open(d/'first.png').convert('RGB');ref=Image.open(d/'reference.png').convert('RGB')
        assert frame.getpixel((200,200))[1]>240 and frame.getpixel((200,200))[0]<25,'overlay missing'
        # Compare the lower region, excluding the burned-in overlay. Tolerate codec/scaler differences.
        diff=ImageStat.Stat(ImageChops.difference(frame.crop((0,400,1080,1920)),ref.crop((0,400,1080,1920))))
        assert sum(diff.mean)/3<12,('trim frame mismatch',diff.mean)
        checks[0]['pixelMeanAbsoluteError']=diff.mean
        assert Image.open(d/'trim-audio-overlay.jpg').getpixel((200,200))[1]>240,'cover lacks overlay'
        checked(['ffmpeg','-v','error','-ss','0.4','-i',d/'trim-audio-overlay.mp4','-frames:v','1',d/'cover-reference.png'])
        cover_diff=ImageStat.Stat(ImageChops.difference(Image.open(d/'trim-audio-overlay.jpg').convert('RGB'),Image.open(d/'cover-reference.png').convert('RGB')))
        assert sum(cover_diff.mean)/3<12,('cover timestamp mismatch',cover_diff.mean)
        checks[0]['coverMeanAbsoluteError']=cover_diff.mean
        streams=json.loads(checked(['ffprobe','-v','error','-show_streams','-of','json',d/'trim-audio-overlay.mp4']))['streams']
        checks[0]['independentStreams']=streams
        starts=[float(s.get('start_time',0)) for s in streams];ends=[float(s.get('duration',0))+float(s.get('start_time',0)) for s in streams]
        assert max(starts)-min(starts)<.05 and max(ends)-min(ends)<.1,'A/V timeline diverged'
        muted=export('muted',{'muted':True});assert not muted['hasAudio']
        checked(['ffmpeg','-v','error','-i',d/'source.mp4','-an','-c:v','copy',d/'silent-source.mp4'])
        silent=export('no-audio',{'sourceUri':(d/'silent-source.mp4').as_uri()});assert not silent['hasAudio']
        export('crop-rotate-blur',{'geometry':{'width':3200,'height':2400,'left':-900,'top':-200},'transform':{'x':100,'y':-90,'scale':1.2,'rotation':.4},'blur':True,'blurRadius':40})
        checked(['ffmpeg','-v','error','-i',d/'source.mp4','-c','copy','-metadata:s:v:0','rotate=90',d/'rotated-source.mp4'])
        export('source-display-rotation',{'sourceUri':(d/'rotated-source.mp4').as_uri(),'geometry':{'width':1440,'height':1920,'left':-180,'top':0}})
        checked(['ffmpeg','-v','error','-i',d/'source-display-rotation.mp4','-frames:v','1',d/'rotation-first.png'])
        checked(['ffmpeg','-v','error','-ss','1','-i',d/'rotated-source.mp4','-vf','scale=1440:1920,crop=1080:1920:180:0','-frames:v','1',d/'rotation-reference.png'])
        rotation_diff=ImageStat.Stat(ImageChops.difference(Image.open(d/'rotation-first.png').convert('RGB').crop((0,400,1080,1920)),Image.open(d/'rotation-reference.png').convert('RGB').crop((0,400,1080,1920))))
        assert sum(rotation_diff.mean)/3<12,('source rotation mismatch',rotation_diff.mean)
        export('cover-between-frames',{'coverTimeMs':457.3})
        cover=export('cover-fallback',{'coverTimeMs':-9999});assert cover['coverTimeMs']==0
        export('hidden-video',{'visible':False});pixel=Image.open(d/'hidden-video.jpg').getpixel((700,1000));assert max(abs(a-b) for a,b in zip(pixel,(23,20,18)))<4
        export('invalid-range',{'startMs':-100},'RANGE')
        (d/'broken-input.mp4').write_bytes(b'broken video')
        export('corrupt',{'sourceUri':(d/'broken-input.mp4').as_uri()},'')
        checked(['ffmpeg','-v','error','-i',d/'source.mp4','-an','-c:v','ffv1',d/'unsupported.mkv'])
        export('unsupported-codec-container',{'sourceUri':(d/'unsupported.mkv').as_uri()},'')
        export('cancel-before',{'preCancel':True},'CANCELLED')
        export('cancel-during',{'cancelDuring':True},'CANCELLED')
        export('timeout',{'timeoutMs':1},'TIMEOUT')
        assert hashlib.sha256((d/'source.mp4').read_bytes()).hexdigest()==original_hash,'source changed'
        if args.artifacts:
            args.artifacts.mkdir(parents=True,exist_ok=True)
            for name in ['source.mp4','trim-audio-overlay.mp4','trim-audio-overlay.jpg','first.png','reference.png','cover-reference.png']:
                shutil.copyfile(d/name,args.artifacts/name)
    print(json.dumps({'platform':'macOS AVFoundation shared engine (not iOS device)','nativeMocks':False,'passed':len(checks),'checks':checks},ensure_ascii=False,indent=2))
if __name__=='__main__': main()
