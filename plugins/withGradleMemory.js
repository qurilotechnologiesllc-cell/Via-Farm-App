const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

const gradleProperties = {
  'org.gradle.jvmargs': '-Xmx3g -XX:MaxMetaspaceSize=768m',
  'org.gradle.parallel': 'false',
  'org.gradle.workers.max': '1',
  'kotlin.daemon.jvmargs': '-Xmx1536m',
  'org.gradle.caching': 'true',
};

module.exports = function withGradleMemory(config) {
  return withGradleProperties(config, (config) => {
    for (const [key, value] of Object.entries(gradleProperties)) {
      AndroidConfig.BuildProperties.updateAndroidBuildProperty(config.modResults, key, value);
    }
    return config;
  });
};
