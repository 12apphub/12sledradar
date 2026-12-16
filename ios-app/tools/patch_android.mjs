// Background Runner 4.1 links a local .aar inside its library module, which the Android Gradle Plugin 9 refuses.
// Fix: the library only compiles against it, and the app module packages it (see android/app/build.gradle).
// Runs after `npm ci` (Android build only); safe to run twice.
import { readFileSync, writeFileSync } from 'node:fs';
const f = new URL('../node_modules/@capacitor/background-runner/android/build.gradle', import.meta.url);
const s = readFileSync(f, 'utf8');
const from = "implementation files('src/main/libs/android-js-engine-release.aar')";
if (s.includes(from)) {
  writeFileSync(f, s.replace(from, "compileOnly files('src/main/libs/android-js-engine-release.aar')"));
  console.log('background-runner patched for AGP 9');
} else console.log('background-runner: nothing to patch');
