/**
 * Genera el APK de Buck Me con EAS Build:  npm run apk
 * Inicia sesión en Expo si hace falta, vincula el proyecto la primera vez y lanza la compilación.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const eas = (args, quiet = false) =>
  spawnSync(`npx --yes eas-cli@latest ${args}`, {
    cwd: root,
    shell: true,
    stdio: quiet ? 'ignore' : 'inherit',
    // Permite compilar aunque no tengas git instalado.
    env: { ...process.env, EAS_NO_VCS: '1', EAS_PROJECT_ROOT: root },
  }).status === 0;

const step = (msg) => console.log(`\n▶ ${msg}\n`);
const stop = (msg) => {
  console.error(`\n✖ ${msg}\n  Copia todo lo que ha salido en la terminal y pégaselo a Claude.\n`);
  process.exit(1);
};

step('Comprobando tu sesión de Expo (la primera vez puede tardar un minuto)...');
if (!eas('whoami', true)) {
  step('Inicia sesión con tu cuenta de expo.dev');
  if (!eas('login')) stop('No se ha podido iniciar sesión.');
}

const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
if (!app.expo.extra?.eas?.projectId) {
  step('Vinculando Buck Me con tu cuenta (solo esta vez). Responde "Y" si te pregunta.');
  if (!eas('init')) stop('No se ha podido vincular el proyecto.');
}

step('Compilando el APK. Si te pregunta por el Android Keystore, responde "Y".');
if (!eas('build --platform android --profile preview')) stop('La compilación no ha terminado bien.');

console.log('\n✔ Listo. Abre en el móvil el enlace (o escanea el QR) de arriba para descargar e instalar Buck Me.\n');
