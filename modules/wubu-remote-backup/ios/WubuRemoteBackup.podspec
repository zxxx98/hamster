Pod::Spec.new do |s|
  s.name = 'WubuRemoteBackup'
  s.version = '1.0.0'
  s.summary = 'Background ZIP backups for WUBU'
  s.author = 'WUBU'
  s.homepage = 'https://github.com/zxxx98/hamster'
  s.license = { :type => 'Proprietary', :text => 'Copyright (c) 2026 zxxx98. Personal non-commercial self-deployment only; see LICENSE in repository root.' }
  s.source = { :git => s.homepage + '.git' }
  s.platform = :ios, '15.1'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '**/*.swift'
  s.dependency 'ExpoModulesCore'
  s.dependency 'ZIPFoundation', '~> 0.9.20'
end
