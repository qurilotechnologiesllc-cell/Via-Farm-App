const { AndroidConfig, withGradleProperties } = require('expo/config-plugins');

const gradleProperties = {
  'org.gradle.jvmargs': '-Xmx4g -XX:MaxMetaspaceSize=1g',
  'org.gradle.parallel': 'false',
  'org.gradle.workers.max': '2',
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
