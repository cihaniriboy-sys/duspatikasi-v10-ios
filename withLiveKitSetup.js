const { withMainApplication } = require('@expo/config-plugins');

module.exports = function withLiveKitSetup(config) {
  return withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('LiveKitReactNative.setup')) {
      contents = contents.replace(
        'super.onCreate()',
        'super.onCreate()\n    com.livekit.reactnative.LiveKitReactNative.setup(this)'
      );
      cfg.modResults.contents = contents;
    }
    return cfg;
  });
};
