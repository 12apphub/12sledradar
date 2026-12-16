# Gives the app and the widget a shared keychain group (TEAM.com.apphub12.sledradar.shared), so the widget
# follows the app's language and last opened spot. Run in CI after add_widget.rb. Idempotent.
require 'xcodeproj'
require 'fileutils'
proj_path = File.expand_path('../ios/App/App.xcodeproj', __dir__)
p = Xcodeproj::Project.open(proj_path)
FileUtils.cp(File.join(__dir__, 'SledWidget.entitlements'), File.expand_path('../ios/App/SledWidget/SledWidget.entitlements', __dir__))
{ 'App' => 'App/App.entitlements', 'SledWidget' => 'SledWidget/SledWidget.entitlements' }.each do |name, path|
  t = p.targets.find { |x| x.name == name } or next
  t.build_configurations.each { |c| c.build_settings['CODE_SIGN_ENTITLEMENTS'] = path }
end
p.save
puts 'App Group entitlements set'
