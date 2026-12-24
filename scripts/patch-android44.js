/**
 * Android 4.4 (API 19) patch for OrionTV legacy build (RN 0.63 / tvOS fork).
 * Run after native android project exists. Safe to run multiple times.
 */
const fs = require('fs');
const path = require('path');

function patchFile(file, replacers) {
  if (!fs.existsSync(file)) {
    console.log(`[skip] ${file} not found`);
    return;
  }
  let content = fs.readFileSync(file, 'utf8');
  const original = content;
  for (const { from, to } of replacers) {
    content = typeof from === 'string' ? content.split(from).join(to) : content.replace(from, to);
  }
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`[patched] ${file}`);
  } else {
    console.log(`[no-change] ${file}`);
  }
}

const root = process.cwd();
const appBuildGradle = path.join(root, 'android', 'app', 'build.gradle');
const rootBuildGradle = path.join(root, 'android', 'build.gradle');
const gradleProps = path.join(root, 'android', 'gradle.properties');
const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

patchFile(rootBuildGradle, [
  { from: /minSdkVersion\s*=\s*\d+/g, to: 'minSdkVersion = 19' },
  { from: /targetSdkVersion\s*=\s*\d+/g, to: 'targetSdkVersion = 28' },
  { from: /compileSdkVersion\s*=\s*\d+/g, to: 'compileSdkVersion = 29' },
  { from: /buildToolsVersion\s*=\s*"[^"]+"/g, to: 'buildToolsVersion = "29.0.3"' },
]);

if (fs.existsSync(rootBuildGradle)) {
  let c = fs.readFileSync(rootBuildGradle, 'utf8');
  if (!c.includes('force-minsdk-19')) {
    c += `

// force-minsdk-19
subprojects { subproject ->
    afterEvaluate { project ->
        if (project.hasProperty("android")) {
            android {
                defaultConfig {
                    minSdkVersion 19
                }
                compileOptions {
                    sourceCompatibility JavaVersion.VERSION_1_8
                    targetCompatibility JavaVersion.VERSION_1_8
                }
            }
        }
    }
}
`;
    fs.writeFileSync(rootBuildGradle, c, 'utf8');
    console.log('[patched] root build.gradle subprojects override');
  }
}

patchFile(appBuildGradle, [
  { from: /minSdkVersion\s+\d+/g, to: 'minSdkVersion 19' },
  { from: /targetSdkVersion\s+\d+/g, to: 'targetSdkVersion 28' },
  { from: /compileSdkVersion\s+\d+/g, to: 'compileSdkVersion 29' },
]);

if (fs.existsSync(appBuildGradle)) {
  let c = fs.readFileSync(appBuildGradle, 'utf8');
  let changed = false;
  if (!c.includes('multiDexEnabled true')) {
    c = c.replace('defaultConfig {', "defaultConfig {\n        multiDexEnabled true");
    changed = true;
  }
  if (!c.includes('androidx.multidex:multidex') && !c.includes('com.android.support:multidex')) {
    c = c.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'androidx.multidex:multidex:2.0.1'");
    changed = true;
  }
  if (!c.includes('vectorDrawables.useSupportLibrary')) {
    c = c.replace('defaultConfig {', "defaultConfig {\n        vectorDrawables.useSupportLibrary = true");
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(appBuildGradle, c, 'utf8');
    console.log('[patched] app/build.gradle extras');
  }
}

patchFile(gradleProps, [
  { from: /android\.enableJetifier\s*=\s*\S+/g, to: 'android.enableJetifier=true' },
  { from: /android\.useAndroidX\s*=\s*\S+/g, to: 'android.useAndroidX=true' },
]);

if (fs.existsSync(gradleProps)) {
  let c = fs.readFileSync(gradleProps, 'utf8');
  const ensure = (line) => { const k=line.split('=')[0]+'='; if (!c.includes(k)) c += '\n' + line; };
  ensure('org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8');
  ensure('android.useAndroidX=true');
  ensure('android.enableJetifier=true');
  fs.writeFileSync(gradleProps, c, 'utf8');
  console.log('[patched] gradle.properties extras');
}

if (fs.existsSync(manifest)) {
  let c = fs.readFileSync(manifest, 'utf8');
  const o = c;
  if (!c.includes('xmlns:tools=')) {
    c = c.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android"',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"');
  }
  if (!c.includes('tools:overrideLibrary')) {
    c = c.replace('<uses-feature android:name="android.software.leanback" android:required="false" />',
`<uses-feature android:name="android.software.leanback" android:required="false" />
    <uses-sdk android:minSdkVersion="19" android:targetSdkVersion="28" tools:overrideLibrary="com.facebook.react,com.facebook.react.common,com.facebook.react.turbomodule.core,com.facebook.hermes,com.facebook.soloader,com.facebook.debug,com.facebook.yoga,com.facebook.fbjni,com.swmansion.reanimated,com.swmansion.gesturehandler,com.swmansion.rnscreens,com.th3rdwave.safeareacontext,org.reactnative.maskedview,com.reactnativecommunity.asyncstorage,com.reactnativecommunity.netinfo,com.oblador.vectoricons,com.horcrux.svg,com.reactnativecommunity.cookies,com.asterinet.react.tcpsocket,com.RNFetchBlob,com.vinzscam.reactnativefileviewer,com.brentvatne.react,com.reactnativecommunity.slider,androidx.multidex,com.yqritc.scalablevideoview" />`);
  } else if (!c.includes('com.yqritc.scalablevideoview')) {
    c = c.replace(/tools:overrideLibrary="([^"]*)"/,
      'tools:overrideLibrary="$1,com.yqritc.scalablevideoview"');
  }
  if (!c.includes('android:largeHeap="true"')) {
    c = c.replace('<application', '<application android:largeHeap="true"');
  }
  if (c !== o) { fs.writeFileSync(manifest, c, 'utf8'); console.log('[patched] AndroidManifest.xml'); }
}

const javaRoot = path.join(root, 'android', 'app', 'src', 'main', 'java');
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  let out = [];
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(p)); else if (e.name === 'MainApplication.java' || e.name === 'MainApplication.kt') out.push(p);
  }
  return out;
}
for (const f of walk(javaRoot)) {
  let c = fs.readFileSync(f, 'utf8'); const o = c;
  if (!c.includes('MultiDexApplication')) {
    c = c.replace(/extends Application/g, 'extends androidx.multidex.MultiDexApplication');
  }
  if (c.includes('extends android.support.multidex.MultiDexApplication')) {
    c = c.replace(/extends android.support.multidex.MultiDexApplication/g, 'extends androidx.multidex.MultiDexApplication');
  }
  if (c !== o) { fs.writeFileSync(f, c, 'utf8'); console.log('[patched] ' + f); }
}

console.log('Android 4.4 legacy patch completed.');
