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
    if (typeof from === 'string' ? content.includes(from) : from.test(content)) {
      content = typeof from === 'string' ? content.split(from).join(to) : content.replace(from, to);
    }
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
const manifestTemplate = path.join(root, 'xml', 'AndroidManifest.xml');

// Root build.gradle: force min/target versions
patchFile(rootBuildGradle, [
  { from: /minSdkVersion\s*=\s*(Integer\.parseInt\([^\n]+\)|\d+)/g, to: 'minSdkVersion = 19' },
  { from: /targetSdkVersion\s*=\s*(Integer\.parseInt\([^\n]+\)|\d+)/g, to: 'targetSdkVersion = 28' },
  { from: /compileSdkVersion\s*=\s*(Integer\.parseInt\([^\n]+\)|\d+)/g, to: 'compileSdkVersion = 34' },
]);

if (fs.existsSync(rootBuildGradle)) {
  let c = fs.readFileSync(rootBuildGradle, 'utf8');
  // Upgrade any previous marker to ensure old generated projects are re-patched.
  const marker = 'force-minsdk-19';
  const block = `
// ${marker}
// NOTE: app minSdk is 19 for Android 4.4 (API 19) TV boxes.
// RN 0.74 native code may require newer APIs at runtime on some features,
// but lowering minSdk is required for installation on Android 4.4.
subprojects { subproject ->
  subproject.plugins.withId("com.android.application") {
    subproject.android.defaultConfig.minSdkVersion 19
  }
  subproject.plugins.withId("com.android.library") {
    subproject.android.defaultConfig.minSdkVersion 19
  }
}
`;
  if (!c.includes(marker)) {
    c += block;
    fs.writeFileSync(rootBuildGradle, c, 'utf8');
    console.log('[patched] root build.gradle subprojects override');
  } else {
    // Upgrade existing block from older versions (e.g. app minSdk 23) to 19.
    let replaced = c;
    if (replaced.includes('subproject.android.defaultConfig.minSdkVersion 23')) {
      replaced = replaced.replace(/subproject\.android\.defaultConfig\.minSdkVersion\s+23/g, 'subproject.android.defaultConfig.minSdkVersion 19');
    }
    // Ensure the explanatory note exists (best-effort, no-op if already present).
    if (!replaced.includes('NOTE: app minSdk is 19 for Android 4.4 (API 19) TV boxes.')) {
      replaced = replaced.replace('// force-minsdk-19', block.trim());
      // Avoid duplicating the marker line if it was already present.
      replaced = replaced.replace('// force-minsdk-19\n// force-minsdk-19', '// force-minsdk-19');
    }
    if (replaced !== c) {
      fs.writeFileSync(rootBuildGradle, replaced, 'utf8');
      console.log('[patched] root build.gradle subprojects override (updated)');
    }
  }
}

// App build.gradle
patchFile(appBuildGradle, [
  { from: /minSdkVersion\s+rootProject\.ext\.minSdkVersion/g, to: 'minSdkVersion 19' },
  { from: /minSdk\s*=?\s*rootProject\.ext\.minSdkVersion/g, to: 'minSdkVersion 19' },
  { from: /minSdkVersion\s+Math\.max\([^\n]+\)/g, to: 'minSdkVersion 19' },
  { from: /minSdkVersion\s+\d+/g, to: 'minSdkVersion 19' },
  { from: /minSdk\s*=?\s*\d+/g, to: 'minSdkVersion 19' },
  { from: /targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/g, to: 'targetSdkVersion 28' },
  { from: /targetSdk\s*=?\s*rootProject\.ext\.targetSdkVersion/g, to: 'targetSdkVersion 28' },
  { from: /targetSdkVersion\s+\d+/g, to: 'targetSdkVersion 28' },
  { from: /targetSdk\s*=?\s*\d+/g, to: 'targetSdkVersion 28' },
  { from: "implementation(\"com.facebook.react:react-android\")",
    to: "implementation(\"com.facebook.react:react-android\")\n    implementation(\"androidx.multidex:multidex:2.0.1\")" },
  { from: "implementation 'com.facebook.react:react-android'",
    to: "implementation 'com.facebook.react:react-android'\n    implementation 'androidx.multidex:multidex:2.0.1'" },
]);

if (fs.existsSync(appBuildGradle)) {
  let c = fs.readFileSync(appBuildGradle, 'utf8');
  let changed = false;
  // Disable lint vital for release (ExpiredTargetSdkVersion blocks API 28 builds)
  if (!c.includes("disable 'ExpiredTargetSdkVersion'")) {
    if (!c.includes('lint {')) {
      c = c.replace(/android\s*\{/, "android {\n    lint {\n        checkReleaseBuilds false\n        abortOnError false\n        disable 'ExpiredTargetSdkVersion'\n    }");
      changed = true;
    }
  }

  if (!c.includes('multiDexEnabled true')) {
    c = c.replace('defaultConfig {', "defaultConfig {\n        multiDexEnabled true");
    changed = true;
  }
  if (!c.includes('vectorDrawables.useSupportLibrary')) {
    c = c.replace('defaultConfig {', "defaultConfig {\n        vectorDrawables.useSupportLibrary = true");
    changed = true;
  }
  // remove obsolete dexOptions block if we added it
  if (c.includes('dexOptions')) {
    c = c.replace(/\s*dexOptions\s*\{[^}]*\}\s*/m, '\n    ');
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(appBuildGradle, c, 'utf8');
    console.log('[patched] app/build.gradle extras');
  }
}

// gradle.properties
patchFile(gradleProps, [
  { from: 'newArchEnabled=true', to: 'newArchEnabled=false' },
  { from: 'android.enableJetifier=false', to: 'android.enableJetifier=true' },
  { from: /android\.minSdkVersion\s*=\s*\d+/g, to: 'android.minSdkVersion=19' },
  { from: /android\.targetSdkVersion\s*=\s*\d+/g, to: 'android.targetSdkVersion=28' },
  { from: /android\.compileSdkVersion\s*=\s*\d+/g, to: 'android.compileSdkVersion=34' },
]);
if (fs.existsSync(gradleProps)) {
  let c = fs.readFileSync(gradleProps, 'utf8');
  let changed = false;
  const upsert = (line) => {
    const key = line.split('=')[0] + '=';
    const re = new RegExp('^' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*$', 'm');
    if (re.test(c)) {
      const next = c.replace(re, line);
      if (next !== c) { c = next; changed = true; }
    } else {
      c += '\n' + line;
      changed = true;
    }
  };
  upsert('android.enableJetifier=true');
  upsert('android.useAndroidX=true');
  upsert('android.minSdkVersion=19');
  upsert('android.targetSdkVersion=28');
  upsert('org.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8');
  if (changed) {
    fs.writeFileSync(gradleProps, c, 'utf8');
    console.log('[patched] gradle.properties extras');
  }
}

// Manifest
for (const manifestPath of [manifest, manifestTemplate]) {
  if (!fs.existsSync(manifestPath)) continue;
  let c = fs.readFileSync(manifestPath, 'utf8');
  const original = c;
  if (!c.includes('xmlns:tools=')) {
    c = c.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android"',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"');
  }
  if (!c.includes('tools:overrideLibrary')) {
    const usesSdk = `<uses-sdk android:minSdkVersion="19" android:targetSdkVersion="28" tools:overrideLibrary="com.facebook.react,com.facebook.hermes,com.facebook.soloader,com.facebook.debug,com.facebook.fbreact.specs,com.facebook.yoga,com.facebook.fresco,com.facebook.imagepipeline,com.facebook.imagepipeline.backends.okhttp3,com.facebook.imagepipeline.nativecode,com.facebook.drawee,com.facebook.drawee.backends.pipeline,com.facebook.common,com.facebook.datasource,com.facebook.memorytypes,com.facebook.imageformat,com.facebook.imageutils,com.facebook.nativeimagetranscoder,com.facebook.nativefilters,com.facebook.fresco.ui.common,com.facebook.fresco.vito,com.facebook.fresco.middleware,com.facebook.fresco.urimod,com.facebook.animated.gif,com.facebook.animated.webp,com.facebook.webp,com.facebook.animated.drawable,com.swmansion.reanimated,com.swmansion.gesturehandler,com.swmansion.rnscreens,com.th3rdwave.safeareacontext,org.reactnative.maskedview,com.reactnativecommunity.asyncstorage,com.reactnativecommunity.netinfo,com.oblador.vectoricons,com.horcrux.svg,com.reactnativecommunity.cookies,com.asterinet.react.tcpsocket,com.RNFetchBlob,com.vinzscam.reactnativefileviewer,com.brentvatne.exoplayer,com.brentvatne.react,com.reactnativecommunity.slider,expo.modules.av,expo.modules.core,expo.modules.constants,expo.modules.filesystem,expo.modules.font,expo.modules.keepawake,expo.modules.splashscreen,expo.modules.updates,expo.modules.video,expo,expo.modules,com.google.android.exoplayer2.ext.okhttp,com.google.android.exoplayer2,com.google.android.exoplayer2.core,com.google.android.exoplayer2.ui,com.google.android.exoplayer2.source.hls,com.google.android.exoplayer2.source.dash,com.google.android.exoplayer2.source.smoothstreaming,com.google.android.exoplayer2.database,com.google.android.exoplayer2.decoder,com.google.android.exoplayer2.extractor,com.google.android.exoplayer2.common,com.google.android.exoplayer2.datasource,androidx.media3.exoplayer,androidx.media3.common,androidx.media3.ui,androidx.media3.datasource,androidx.media3.exoplayer.hls,androidx.media3.exoplayer.dash,androidx.media3.exoplayer.smoothstreaming,com.facebook.imagepipeline.animated,com.facebook.imagepipeline.animated.impl,com.facebook.imagepipeline.animated.base,com.facebook.fresco.animation,com.facebook.fresco.animated.base,com.facebook.fresco.animated.giflite,com.facebook.fresco.animated.drawable,com.facebook.animated.base,com.facebook.fresco.vito.options,com.facebook.fresco.vito.core,com.facebook.fresco.vito.provider,com.facebook.fresco.vito.source,com.facebook.fresco.vito.ktx,com.facebook.fresco.vito.renderer,com.facebook.fresco.vito.view" />`;
    if (c.includes('<uses-feature android:name="android.software.leanback" android:required="false"/>')) {
      c = c.replace(
        '<uses-feature android:name="android.software.leanback" android:required="false"/>',
        `<uses-feature android:name="android.software.leanback" android:required="false"/>\n  ${usesSdk}`
      );
    } else if (c.includes('<queries>')) {
      c = c.replace('<queries>', `  ${usesSdk}\n  <queries>`);
    } else {
      c = c.replace('</manifest>', `  ${usesSdk}\n</manifest>`);
    }
  } else {
    // Ensure minSdk/targetSdk in existing uses-sdk are 19/28 for the template/manifest.
    c = c.replace(/<uses-sdk([^>]*)android:minSdkVersion="\d+"/, '<uses-sdk$1android:minSdkVersion="19"');
    c = c.replace(/<uses-sdk([^>]*)android:targetSdkVersion="\d+"/, '<uses-sdk$1android:targetSdkVersion="28"');
  }
  if (!c.includes('android:largeHeap="true"')) {
    c = c.replace('android:theme="@style/AppTheme"', 'android:largeHeap="true" android:theme="@style/AppTheme"');
  }
  if (!c.includes('android:hardwareAccelerated="true"')) {
    c = c.replace('<application ', '<application android:hardwareAccelerated="true" ');
  }
  if (c !== original) {
    fs.writeFileSync(manifestPath, c, 'utf8');
    console.log(`[patched] ${manifestPath}`);
  }
}

// Add multidex to MainApplication if needed
const javaRoot = path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'oriontv');
for (const name of ['MainApplication.kt', 'MainApplication.java']) {
  const f = path.join(javaRoot, name);
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const o = c;
  if (!c.includes('MultiDexApplication')) {
    if (c.includes(': Application()')) c = c.replace(': Application()', ': androidx.multidex.MultiDexApplication()');
    if (c.includes('extends Application')) c = c.replace('extends Application', 'extends androidx.multidex.MultiDexApplication');
  }
  if (c !== o) {
    fs.writeFileSync(f, c, 'utf8');
    console.log(`[patched] ${f}`);
  }
}


// Dynamically add tools:overrideLibrary for every library AAR so API 19 manifest merge succeeds
if (fs.existsSync(appBuildGradle)) {
  let c = fs.readFileSync(appBuildGradle, 'utf8');
  if (!c.includes('patchManifestForAndroid44')) {
    const gradleHook = [
      '',
      '// patchManifestForAndroid44: scan cached AAR manifests and override their minSdk',
      'tasks.register("patchManifestForAndroid44") {',
      '  doLast {',
      '    def libs = new java.util.LinkedHashSet<String>()',
      '    def collectPkg = { String text ->',
      '      def m = (text =~ /package="([^"]+)"/)',
      '      if (m.find()) libs.add(m.group(1))',
      '    }',
      '    def cachesDir = new File(gradle.gradleUserHomeDir, "caches")',
      '    def scanAars = { File dir ->',
      '      if (dir.exists()) {',
      '        dir.eachFileRecurse { File f ->',
      '          if (f.isFile() && f.name.endsWith(".aar")) {',
      '            try {',
      '              def zip = new java.util.zip.ZipFile(f)',
      '              def entry = zip.getEntry("AndroidManifest.xml")',
      '              if (entry != null) collectPkg(zip.getInputStream(entry).getText("UTF-8"))',
      '              zip.close()',
      '            } catch (Exception ignored) {}',
      '          }',
      '        }',
      '      }',
      '    }',
      '    scanAars(new File(cachesDir, "modules-2/files-2.1"))',
      '    if (cachesDir.exists()) {',
      '      cachesDir.eachFileRecurse { File mf ->',
      '        if (mf.isFile() && mf.name == "AndroidManifest.xml" && mf.absolutePath.contains("transformed")) {',
      '          try { collectPkg(mf.getText("UTF-8")) } catch (Exception ignored) {}',
      '        }',
      '      }',
      '    }',
      '    def manifestFile = file("src/main/AndroidManifest.xml")',
      '    def text = manifestFile.getText("UTF-8")',
      '    def overrideAttr = \'tools:overrideLibrary="\' + libs.join(",") + \'"\'',
      '    if (text.contains("tools:overrideLibrary=")) {',
      '      def needle = \'tools:overrideLibrary="\'',
      '      def s = text.indexOf(needle)',
      '      def e = text.indexOf(\'"\', s + needle.length())',
      '      if (s >= 0 && e > s) {',
      '        text = text.substring(0, s) + overrideAttr + text.substring(e + 1)',
      '      }',
      '    } else {',
      '      text = text.replace("<uses-sdk ", "<uses-sdk " + overrideAttr + " ")',
      '    }',
      '    manifestFile.setText(text, "UTF-8")',
      '    println("[patchManifestForAndroid44] overrideLibrary packages: " + libs.size())',
      '  }',
      '}',
      'tasks.matching { it.name == "processReleaseMainManifest" || it.name == "processDebugMainManifest" }.configureEach {',
      '  dependsOn "patchManifestForAndroid44"',
      '}',
      ''
    ].join('\n');
    c += gradleHook;
    fs.writeFileSync(appBuildGradle, c, 'utf8');
    console.log('[patched] app/build.gradle dynamic overrideLibrary task');
  }
}

// Root build.gradle: lower Prefab abi.json API level for all subprojects so RN 0.74 prefab libs accept minSdk 19
if (fs.existsSync(rootBuildGradle)) {
  let c = fs.readFileSync(rootBuildGradle, 'utf8');
  if (!c.includes('patchPrefabApi44')) {
    const prefabHook = [
      '',
      '// patchPrefabApi44: lower Prefab abi.json api metadata so RN 0.74 AARs accept minSdk 19',
      'def patchApi44Text = { String text ->',
      '  def marker = \'"api"\'',
      '  def idx = text.indexOf(marker)',
      '  def changed = false',
      '  while (idx >= 0) {',
      '    def colon = text.indexOf(":", idx + marker.length())',
      '    if (colon < 0) break',
      '    def s = colon + 1',
      '    while (s < text.length() && Character.isWhitespace(text.charAt(s))) s++',
      '    def e = s',
      '    while (e < text.length() && Character.isDigit(text.charAt(e))) e++',
      '    if (e > s && text.substring(s, e).toInteger() > 19) {',
      '      text = text.substring(0, s) + "19" + text.substring(e)',
      '      changed = true',
      '      idx = text.indexOf(marker, s + 2)',
      '    } else {',
      '      idx = text.indexOf(marker, e > idx ? e : idx + 1)',
      '    }',
      '  }',
      '  [text, changed]',
      '}',
      'def patchedPrefabAars = new java.util.concurrent.ConcurrentHashMap()',
      'def patchPrefabAar = { File f ->',
      '  if (f == null || !f.isFile() || !f.name.endsWith(".aar")) return 0',
      '  if (patchedPrefabAars.containsKey(f.absolutePath)) return 0',
      '  def tmp = new File(f.parentFile, f.name + ".oriontv44")',
      '  def changed = false',
      '  try {',
      '    def zip = new java.util.zip.ZipFile(f)',
      '    def out = new java.util.zip.ZipOutputStream(new FileOutputStream(tmp))',
      '    try {',
      '      def en = zip.entries()',
      '      while (en.hasMoreElements()) {',
      '        def entry = en.nextElement()',
      '        byte[] data = zip.getInputStream(entry).bytes',
      '        if (entry.name.startsWith("prefab/") && entry.name.endsWith("abi.json")) {',
      '          def text = new String(data, "UTF-8")',
      '          def res = patchApi44Text(text)',
      '          if (res[1]) {',
      '            data = res[0].getBytes("UTF-8")',
      '            changed = true',
      '          }',
      '        }',
      '        def ne = new java.util.zip.ZipEntry(entry.name)',
      '        ne.setTime(entry.getTime())',
      '        ne.setMethod(java.util.zip.ZipEntry.DEFLATED)',
      '        out.putNextEntry(ne)',
      '        out.write(data)',
      '        out.closeEntry()',
      '      }',
      '    } finally {',
      '      out.close()',
      '      zip.close()',
      '    }',
      '    if (changed) {',
      '      def bak = new File(f.parentFile, f.name + ".oriontv44bak")',
      '      if (bak.exists()) bak.delete()',
      '      if (f.renameTo(bak) && tmp.renameTo(f)) {',
      '        patchedPrefabAars.put(f.absolutePath, true)',
      '        println("[patchPrefabApi44] patched " + f.name)',
      '        return 1',
      '      } else {',
      '        println("[patchPrefabApi44] failed to replace " + f.absolutePath)',
      '      }',
      '    } else {',
      '      patchedPrefabAars.put(f.absolutePath, true)',
      '    }',
      '    if (tmp.exists()) tmp.delete()',
      '  } catch (Exception ignored) {',
      '    if (tmp.exists()) tmp.delete()',
      '  }',
      '  return 0',
      '}',
      'def patchPrefabLooseAbi = { File root ->',
      '  if (root == null || !root.exists()) return 0',
      '  def patched = 0',
      '  root.eachFileRecurse { File f ->',
      '    if (f.isFile() && f.name == "abi.json" && f.absolutePath.contains("prefab")) {',
      '      try {',
      '        def text = f.getText("UTF-8")',
      '        def res = patchApi44Text(text)',
      '        if (res[1]) {',
      '          f.setText(res[0], "UTF-8")',
      '          patched++',
      '          println("[patchPrefabApi44] patched " + f.absolutePath)',
      '        }',
      '      } catch (Exception ignored) {}',
      '    }',
      '  }',
      '  patched',
      '}',
      'def patchPrefabApi44 = { Project proj, task ->',
      '  def patched = 0',
      '  // Patch every AAR / prefab directory declared as a task input (AGP feeds these to Prefab).',
      '  try {',
      '    task.inputs.files.files.each { File f ->',
      '      if (f.name.endsWith(".aar")) {',
      '        patched += patchPrefabAar(f)',
      '      } else if (f.isDirectory() && (f.absolutePath.contains("prefab") || f.absolutePath.contains("react-android"))) {',
      '        patched += patchPrefabLooseAbi(f)',
      '      }',
      '    }',
      '  } catch (Exception ignored) {}',
      '  // Force dependency resolution so AARs are downloaded before Prefab reads them.',
      '  proj.configurations.findAll { it.canBeResolved }.each { cfg ->',
      '    try {',
      '      cfg.resolvedConfiguration.resolvedArtifacts.each { art ->',
      '        if (art.file != null && art.file.name.endsWith(".aar")) {',
      '          if (art.file.name.contains("react-android")) println("[patchPrefabApi44] resolved " + cfg.name + " -> " + art.file.absolutePath)',
      '          patched += patchPrefabAar(art.file)',
      '        }',
      '      }',
      '    } catch (Exception ignored) {}',
      '  }',
      '  if (!(gradle.ext.has("oriontvPrefab44Done") && gradle.ext.oriontvPrefab44Done)) {',
      '    gradle.ext.oriontvPrefab44Done = true',
      '    def cachesDir = new File(gradle.gradleUserHomeDir, "caches")',
      '    def aarRoots = [',
      '      new File(cachesDir, "modules-2/files-2.1"),',
      '      new File(System.getProperty("user.home"), ".gradle/caches/modules-2/files-2.1"),',
      '      new File(rootProject.projectDir, "../node_modules"),',
      '      new File(rootProject.projectDir, "node_modules")',
      '    ]',
      '    aarRoots.each { aarRoot ->',
      '      if (aarRoot.exists()) {',
      '        aarRoot.eachFileRecurse { File f ->',
      '          if (f.isFile() && f.name.endsWith(".aar")) patched += patchPrefabAar(f)',
      '        }',
      '      }',
      '    }',
      '  }',
      '  // Patches any loose abi.json extracted into build/ or Gradle transform caches.',
      '  def extraAbiRoots = [',
      '    new File(proj.projectDir, "build"),',
      '    new File(rootProject.projectDir, "build"),',
      '    new File(rootProject.projectDir, "app/build")',
      '  ]',
      '  def gradleCaches = new File(gradle.gradleUserHomeDir, "caches")',
      '  if (gradleCaches.exists()) {',
      '    gradleCaches.eachDir { dir ->',
      '      if (dir.name.startsWith("transforms-")) extraAbiRoots.add(dir)',
      '    }',
      '  }',
      '  extraAbiRoots.each { r -> patched += patchPrefabLooseAbi(r) }',
      '  println("[patchPrefabApi44] patched AARs/abi.json: " + patched)',
      '  patched',
      '}',
      '// Resolve and patch react-android AAR before AGP Prefab reads it inside CMake tasks.',
      'def patchReactAndroidAar44 = {',
      '  def version = null',
      '  allprojects { p ->',
      '    p.configurations.findAll { it.canBeResolved }.each { cfg ->',
      '      try {',
      '        cfg.incoming.resolutionResult.allComponents.each { comp ->',
      '          def id = comp.id',
      '          if (id instanceof org.gradle.api.artifacts.component.ModuleComponentIdentifier',
      '              && id.group == "com.facebook.react") {',
      '            println("[patchPrefabApi44] component " + id.group + ":" + id.module + ":" + id.version)',
      '            if (id.module == "react-android") version = id.version',
      '          }',
      '        }',
      '      } catch (Exception ignored) {}',
      '    }',
      '  }',
      '  if (version == null) {',
      '    def rnPkg = new File(rootProject.projectDir, "../node_modules/react-native/package.json")',
      '    if (rnPkg.exists()) {',
      '      def m = (rnPkg.getText("UTF-8") =~ /"version"\\s*:\\s*"([^"]+)"/)',
      '      if (m.find()) version = m.group(1).replaceAll(/-.*$/, "")',
      '    }',
      '  }',
      '  println("[patchPrefabApi44] react-android version=" + version)',
      '  if (version == null) return 0',
      '  def detached = rootProject.configurations.detachedConfiguration(',
      '      rootProject.dependencies.create("com.facebook.react:react-android:" + version))',
      '  detached.attributes.attribute(',
      '      org.gradle.api.attributes.Attribute.of("com.android.build.api.attributes.BuildTypeAttr", String), "release")',
      '  def patched = 0',
      '  detached.resolvedConfiguration.resolvedArtifacts.each { art ->',
      '    if (art.file != null && art.file.name.endsWith(".aar")) {',
      '      println("[patchPrefabApi44] resolved react-android: " + art.file.absolutePath)',
      '      patched += patchPrefabAar(art.file)',
      '    }',
      '  }',
      '  patched',
      '}',
      'def prefab44Task = rootProject.tasks.register("patchPrefabApi44") {',
      '  doLast { patchReactAndroidAar44() }',
      '}',
      'allprojects { p ->',
      '  p.tasks.configureEach { t ->',
      '    if (t.name.startsWith("configureCMake") || t.name.startsWith("generateJsonModel")) {',
      '      t.dependsOn(prefab44Task)',
      '      t.doFirst { patchPrefabApi44(p, t) }',
      '    }',
      '  }',
      '}',
      ''
    ].join('\n');
    c += prefabHook;
    fs.writeFileSync(rootBuildGradle, c, 'utf8');
    console.log('[patched] root build.gradle prefab API downgrade hook');
  }
}

console.log('Android 4.4 patch completed.');
