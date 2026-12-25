/**
 * Excluye todos los datos de Buck Me de las copias automáticas de Android.
 *  - allowBackup="false" (app.json) cubre Auto Backup hasta Android 11.
 *  - A partir de Android 12 hacen falta además dataExtractionRules, o los datos
 *    pueden salir del móvil en una transferencia entre dispositivos.
 */
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const BASIC = ['root', 'file', 'database', 'sharedpref', 'external'];
const ALL = [...BASIC, 'device_root', 'device_file', 'device_database', 'device_sharedpref'];
const excludes = (indent, domains = ALL) => domains.map((d) => `${indent}<exclude domain="${d}" path="." />`).join('\n');

const FILES = {
  'stack_data_extraction_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes('    ')}
  </cloud-backup>
  <device-transfer>
${excludes('    ')}
  </device-transfer>
</data-extraction-rules>
`,
  'stack_backup_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${excludes('  ', BASIC)}
</full-backup-content>
`,
};

module.exports = function withNoBackups(config) {
  config = withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:allowBackup'] = 'false';
    app.$['android:dataExtractionRules'] = '@xml/stack_data_extraction_rules';
    app.$['android:fullBackupContent'] = '@xml/stack_backup_rules';
    AndroidConfig.Manifest.ensureToolsAvailable(cfg.modResults);
    const replace = new Set((app.$['tools:replace'] || '').split(',').filter(Boolean));
    ['android:allowBackup', 'android:dataExtractionRules', 'android:fullBackupContent'].forEach((a) => replace.add(a));
    app.$['tools:replace'] = [...replace].join(',');
    // La librería de audio declara MODIFY_AUDIO_SETTINGS; los efectos de sonido no lo necesitan.
    const perms = cfg.modResults.manifest['uses-permission'] ?? (cfg.modResults.manifest['uses-permission'] = []);
    if (!perms.some((p) => p.$['android:name'] === 'android.permission.MODIFY_AUDIO_SETTINGS'))
      perms.push({ $: { 'android:name': 'android.permission.MODIFY_AUDIO_SETTINGS', 'tools:node': 'remove' } });
    return cfg;
  });
  return withDangerousMod(config, ['android', (cfg) => {
    const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, xml] of Object.entries(FILES)) fs.writeFileSync(path.join(dir, name), xml);
    return cfg;
  }]);
};
