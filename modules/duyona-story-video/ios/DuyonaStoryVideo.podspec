Pod::Spec.new do |s|
  s.name = 'DuyonaStoryVideo'
  s.version = '1.0.0'
  s.summary = 'Duyona local Story video compositor'
  s.description = s.summary
  s.author = 'Duyona'
  s.license = { :type => 'Proprietary' }
  s.homepage = 'https://duyona.com'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'CoreImage', 'ImageIO', 'CoreGraphics', 'AudioToolbox'
  s.source_files = '**/*.swift'
end
