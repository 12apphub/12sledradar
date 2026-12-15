# Adds the SledWidget extension target to the Capacitor Xcode project (run in CI after `npx cap sync ios`). Idempotent.
require 'xcodeproj'
proj_path = File.expand_path('../ios/App/App.xcodeproj', __dir__)
p = Xcodeproj::Project.open(proj_path)
if p.targets.any? { |t| t.name == 'SledWidget' }
  puts 'SledWidget already there'; exit 0
end
app = p.targets.find { |t| t.name == 'App' }
dir = File.expand_path('../ios/App/SledWidget', __dir__)
Dir.mkdir(dir) unless Dir.exist?(dir)
%w[SledWidget.swift Info.plist spots.json].each { |f| FileUtils.cp(File.join(__dir__, f), File.join(dir, f)) }
w = p.new_target(:app_extension, 'SledWidget', :ios, '17.0')
grp = p.main_group.new_group('SledWidget', 'SledWidget')
w.add_file_references([grp.new_file('SledWidget.swift')])
w.add_resources([grp.new_file('spots.json')])
grp.new_file('Info.plist')
app_cfg = app.build_configurations.first.build_settings
w.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.apphub12.sledradar.SledWidget'
  s['INFOPLIST_FILE'] = 'SledWidget/Info.plist'
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['SWIFT_VERSION'] = '5.0'
  s['TARGETED_DEVICE_FAMILY'] = '1'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  s['MARKETING_VERSION'] = app_cfg['MARKETING_VERSION']
  s['CURRENT_PROJECT_VERSION'] = app_cfg['CURRENT_PROJECT_VERSION'] || '1'
  s['CODE_SIGN_STYLE'] = 'Automatic'
  s['SKIP_INSTALL'] = 'YES'
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME'] = ''
end
%w[WidgetKit SwiftUI AppIntents].each do |fw|
  ref = p.frameworks_group.new_file("System/Library/Frameworks/#{fw}.framework", :sdk_root)
  w.frameworks_build_phase.add_file_reference(ref, true)
end
app.add_dependency(w)
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
bf = embed.add_file_reference(w.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
p.save
puts 'SledWidget target added'
