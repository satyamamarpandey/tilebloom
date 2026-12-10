// Patches third-party Capacitor plugins that don't build with the current Android Gradle Plugin.
// Runs from postinstall, so CI and fresh clones get the same fix. Safe to run more than once.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const patches = [
  {
    // in-app-review 8.0.0 uses proguard-android.txt, which AGP 9 rejects.
    file: 'node_modules/@capacitor-community/in-app-review/android/build.gradle',
    from: "getDefaultProguardFile('proguard-android.txt')",
    to: "getDefaultProguardFile('proguard-android-optimize.txt')",
  },
];

for (const p of patches) {
  if (!existsSync(p.file)) continue;
  const src = readFileSync(p.file, 'utf8');
  if (src.includes(p.from)) {
    writeFileSync(p.file, src.split(p.from).join(p.to));
    console.log(`patched ${p.file}`);
  }
}
