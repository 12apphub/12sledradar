# 12 TrailRadar

Off-road trail map and navigation for motorbikes, ATVs and UTVs. Part of 12 App Hub.

- App: Expo (React Native) + Mapbox (`@rnmapbox/maps`), code in `src/`.
- Tabs: Map, Routes, Today, Group, Me (`src/app/`).
- Build: `.github/workflows/trailradar-ios.yml` runs on every push to the `trailradar` branch.
- Secrets used: `MAPBOX_TOKEN` (Mapbox public token), plus the Apple ones shared with 12 SledRadar.
