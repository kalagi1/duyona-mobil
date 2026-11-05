#!/usr/bin/env python3
"""Compile the local module against installed Expo xcframeworks. No app link/sign/run."""
import json
import platform
import subprocess
import tempfile
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sdk=subprocess.check_output(['xcrun','--sdk','iphonesimulator','--show-sdk-path'],text=True).strip()
with tempfile.TemporaryDirectory(prefix='duyona-video-ios-') as directory:
    args=['xcrun','swiftc','-swift-version','5','-module-cache-path',directory+'/cache','-target',platform.machine()+'-apple-ios16.4-simulator','-sdk',sdk,'-parse-as-library','-module-name','DuyonaStoryVideo','-whole-module-optimization','-emit-object','-o',directory+'/DuyonaStoryVideo.o']
    for base in [root/'ios/Pods',root/'node_modules/expo-modules-jsi/apple/Products']:
        for framework in base.rglob('*.xcframework'):
            for variant in framework.iterdir():
                if variant.is_dir() and 'simulator' in variant.name: args+=['-F',str(variant)]
    args+=['-I',str(root/'ios/Pods/Headers/Public'),str(root/'modules/duyona-story-video/ios/StoryVideoEngine.swift'),str(root/'modules/duyona-story-video/ios/DuyonaStoryVideoModule.swift')]
    result=subprocess.run(args,capture_output=True,text=True,timeout=180)
    print(json.dumps({'platform':'iOS simulator arm64 native module object compilation','exitCode':result.returncode,'warnings':result.stderr.count(': warning:'),'log':result.stderr,'fullApplicationLinked':False,'applicationExecuted':False},ensure_ascii=False,indent=2))
    raise SystemExit(result.returncode)
