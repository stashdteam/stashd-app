Pod::Spec.new do |s|
  s.name           = 'WebData'
  s.version        = '1.0.0'
  s.summary        = 'Clears the app web views\' cookies and site data'
  s.description    = 'Stashd local module: clears cookies and website data kept by the app web views.'
  s.author         = 'Stashd'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = "**/*.{h,m,mm,swift}"
end
