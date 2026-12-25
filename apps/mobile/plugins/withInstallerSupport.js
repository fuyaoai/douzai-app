const { withAndroidManifest } = require('@expo/config-plugins');

/** 让 APK 安装 Intent 在 Android 11+ 包可见性限制下也能正常解析到系统包安装器 */
module.exports = function withInstallerSupport(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    if (!Array.isArray(manifest.queries)) manifest.queries = [];
    const q = manifest.queries[0] || {};
    q.intent = q.intent || [];
    const intents = q.intent;
    const has = (action) => intents.some((i) => (i.action || []).some((a) => a.$?.['android:name'] === action));
    if (!has('android.intent.action.VIEW')) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:mimeType': 'application/vnd.android.package-archive' } }],
      });
    }
    if (!has('android.intent.action.INSTALL_PACKAGE')) {
      intents.push({
        action: [{ $: { 'android:name': 'android.intent.action.INSTALL_PACKAGE' } }],
        data: [{ $: { 'android:mimeType': 'application/vnd.android.package-archive' } }],
      });
    }
    manifest.queries = [q];
    return config;
  });
};
