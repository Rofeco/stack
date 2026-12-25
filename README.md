# Buck Me — Gestor financiero personal

App Android nativa (React Native + Expo SDK 57 + TypeScript + Expo Router). Sin base de datos, sin servidores, sin cuentas y sin permiso de Internet: toda la información vive en un archivo JSON dentro del almacenamiento privado de la app.

## Generar el APK

Desde un ordenador (Windows, Mac o Linux):

1. Instala [Node.js 22](https://nodejs.org).
2. Crea una cuenta gratuita en [expo.dev/signup](https://expo.dev/signup).
3. Abre una terminal dentro de esta carpeta y ejecuta:

```bash
npm install
npm run apk
```

`npm run apk` te pide iniciar sesión, vincula el proyecto la primera vez y lanza la compilación en la nube de Expo. Responde `Y` a lo que pregunte (crear el proyecto, generar el Android Keystore). Al terminar te da un enlace y un QR: ábrelo en el móvil, descarga el `.apk` e instálalo.

Equivale a hacerlo a mano:

```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile preview
```

El perfil `preview` de `eas.json` tiene `"buildType": "apk"`: genera un APK, no un AAB.

Notas:
- El identificador es `com.stackfinance.app` (en `app.json`). Si quieres otro, cámbialo antes de la primera instalación.
- Para actualizar la app sin perder datos, compila siempre con la misma cuenta de Expo (misma firma) e instala encima. **Desinstalar borra los datos**: exporta antes una copia.
- El APK no tiene permiso de Internet, por lo que este proyecto está pensado para builds `preview`/`production`. Una *development build* con Metro necesitaría quitar `INTERNET` de `blockedPermissions`.

## Dónde están los datos

En el directorio de documentos privado de la app (`expo-file-system`, `Paths.document`):

| Archivo | Qué es |
|---|---|
| `stack-data.json` | Todos tus datos |
| `stack-data.bak.json` | La versión anterior, por si la última se dañara |
| `stack-data.tmp.json` | Solo existe durante un guardado |

Cada cambio se guarda al momento: se escribe en el temporal, se relee y verifica (checksum + reglas de integridad), se conserva la versión anterior y se renombra. Al abrir, se usa la versión válida más reciente. Si ninguna es válida, la app avisa en lugar de arrancar vacía.

Las copias automáticas de Android (nube y transferencia entre dispositivos) están desactivadas en `plugins/withNoBackups.js`. La única copia es la que exportes tú desde **Configuración**.

## Otros comandos

```bash
npm test            # 28 tests: lógica financiera y almacenamiento, incluidos cortes a mitad de guardado
npm run typecheck   # comprobación de TypeScript
```

## Estructura

```
app/                Pantallas (Expo Router: un archivo = una ruta)
  (tabs)/           Home, Accounts, Activity, Savings, Analytics + botón "+"
  transaction/  account/  goal/  planning/  budgets/  settings/
src/
  domain/           Cálculos puros: dinero, fechas, saldos, estadísticas
  data/             Almacén JSON, operaciones, validación, backup y CSV
  ui/               Componentes, gráficos, tema y estado global
plugins/            Configuración Android: copias automáticas desactivadas
scripts/            npm run apk
tests/              Tests automáticos
assets/             Icono provisional y splash
```

## Novedades de la 1.1.0

- Bloqueo biométrico (activado por defecto): `src/ui/lock.tsx`.
- Notificaciones locales y dos widgets de Android, en el módulo nativo propio `modules/buckme-native/`. Ambos leen el mismo `stack-data.json`.
- Pruebas en un Android 14 emulado: `ci/emulator_test.py` (se ejecutan en GitHub Actions al hacer push a la rama `buckme`).
- El paquete (`com.stackfinance.app`) y los nombres de los archivos de datos se conservan para que la app se actualice encima de la 1.0.0.

## Novedades de la 1.4.0

- Pantalla de bloqueo morada, con huella bien visible, y fondo general con más vida (siguen respetando «sin animaciones» de Android).
- Efectos de sonido locales (`assets/sounds/`, `src/ui/sfx.ts`), activables y con volumen en Ajustes. Sin permisos nuevos.
- Cuentas ordenables por mayor saldo, menor saldo o a mano (mantener pulsado y arrastrar; se guarda).
- Widgets por cuenta: cada uno se configura aparte (`WidgetConfigActivity`) y enseña solo el saldo de su cuenta, nunca el total.

## Novedades de la 1.3.0

- Planes de gasto con desglose: se añaden gastos uno a uno desde el propio plan, con categorías propias.
- Fondo de humo oscuro animado en todas las pantallas.
- El saldo total de Home se muestra en una tarjeta morada.

## Novedades de la 1.2.0

- Navegación entre las pantallas principales deslizando en horizontal.
- Planes de gasto (`app/plan/`, `src/domain/plans.ts`): presupuesto previo de viajes, eventos, etc., con gastos estimados y reales y registro opcional como movimiento.
