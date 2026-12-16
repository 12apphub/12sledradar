# Adds the app's 14 languages (InfoPlist.strings in App/<lang>.lproj) to the Xcode project, so the App Store
# lists all of them and iOS permission texts appear in the phone's language. Idempotent; run in CI after `cap sync`.
require 'xcodeproj'
LANGS = %w[en bg de fr es sv nb fi pl ro tr sr-Latn ru ja]
p = Xcodeproj::Project.open(File.expand_path('../ios/App/App.xcodeproj', __dir__))
app = p.targets.find { |t| t.name == 'App' }
grp = p.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } || p.main_group['App']
vg = grp.children.find { |c| c.isa == 'PBXVariantGroup' && c.name == 'InfoPlist.strings' }
unless vg
  vg = grp.new_variant_group('InfoPlist.strings')
  LANGS.each { |l| f = vg.new_file("#{l}.lproj/InfoPlist.strings"); f.name = l; f.last_known_file_type = 'text.plist.strings' }
  app.resources_build_phase.add_file_reference(vg, true)
end
p.root_object.known_regions = (p.root_object.known_regions | LANGS | ['Base'])
p.root_object.development_region = 'en'
p.save
puts 'languages: ' + p.root_object.known_regions.join(',')
