/**
 * @type {import('@react-native-community/cli-types').UserDependencyConfig}
 */
module.exports = {
  project: {
    android: {
      sourceDir: './android',
      stringsPath: 'app/src/main/res/values/strings.xml',
      manifestPath: 'app/src/main/AndroidManifest.xml',
      buildGradlePath: 'app/build.gradle',
      settingsGradlePath: 'settings.gradle',
    },
  },
};
