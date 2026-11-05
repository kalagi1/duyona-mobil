Pod::Spec.new do |s|
  s.name = 'StoryMediaExport'
  s.version = '1.0.0'
  s.summary = 'Duyona on-device Story media encoding'
  s.description = s.summary
  s.license = { :type => 'UNLICENSED' }
  s.author = 'Duyona'
  s.homepage = 'https://duyona.com'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoCamera'
  s.source_files = '**/*.swift'
  s.frameworks = 'AVFoundation', 'CoreImage', 'ImageIO', 'Photos', 'Speech', 'NaturalLanguage', 'Vision'
end
