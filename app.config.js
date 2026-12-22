// 12 TrailRadar app settings. The Mapbox key comes from the MAPBOX_TOKEN secret at build time.
module.exports = {
  expo: {
    name: '12 TrailRadar',
    slug: 'trailradar',
    version: '0.1.0',
    orientation: 'default',
    icon: './assets/images/icon.png',
    scheme: 'trailradar',
    userInterfaceStyle: 'dark',
    backgroundColor: '#121518',
    ios: {
      bundleIdentifier: 'com.apphub12.trailradar',
      supportsTablet: false,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
    },
    android: {
      package: 'com.apphub12.trailradar',
      adaptiveIcon: { backgroundColor: '#E8742A', foregroundImage: './assets/images/android-icon-foreground.png' },
    },
    plugins: [
      'expo-router',
      '@rnmapbox/maps',
      ['expo-location', {
        locationWhenInUsePermission: 'Shows where you are on the trail map and records your rides, also while the screen is locked.',
        locationAlwaysAndWhenInUsePermission: 'Keeps recording your ride while the screen is locked.',
        isIosBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      }],
      ['expo-splash-screen', { backgroundColor: '#121518', image: './assets/images/splash-icon.png', imageWidth: 160 }],
    ],
    extra: { mapboxToken: process.env.MAPBOX_TOKEN || '' },
    experiments: { typedRoutes: true, reactCompiler: true },
  },
};
