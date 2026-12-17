"""Pruebas de Buck Me en un Android real emulado (API 34). Uso: emulator_test.py <apk>"""
import datetime, json, os, re, subprocess, sys, time
from zoneinfo import ZoneInfo

PKG = 'com.stackfinance.app'
OUT = 'evidencias'
os.makedirs(OUT, exist_ok=True)
results = []

def adb(*a, check=False):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, timeout=180)
    if check and r.returncode: raise RuntimeError(f'{a}: {r.stdout}{r.stderr}')
    return r.stdout + r.stderr
def sh(c): return adb('shell', c)

def ui():
    for _ in range(4):
        sh('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml')
        x = sh('cat /sdcard/ui.xml')
        if '<hierarchy' in x: return x
        time.sleep(1)
    return ''
def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        subprocess.run(['adb', 'exec-out', 'screencap', '-p'], stdout=f)
def wait_for(text, t=40):
    end = time.time() + t
    while True:
        x = ui()
        if text.lower() in x.lower(): return x
        if time.time() > end: return None
        time.sleep(1.5)
def tap_text(pattern):
    x = ui()
    for n in re.finditer(r'<node [^>]*>', x):
        s = n.group(0)
        m = re.search(r'(?:text|content-desc)="(%s)"' % pattern, s, re.I)
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', s)
        if m and b:
            a, c, d, e = map(int, b.groups())
            sh(f'input tap {(a+d)//2} {(c+e)//2}'); return True
    return False
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('  OK   ' if ok else '  FALLO ') + name + (f'  [{detail}]' if detail else ''), flush=True)

def launch():
    sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1')
def home():
    sh('input keyevent KEYCODE_HOME'); time.sleep(3)
def finger(n=1):
    adb('emu', 'finger', 'touch', str(n)); time.sleep(0.6); adb('emu', 'finger', 'remove')

today = datetime.datetime.now(ZoneInfo('Europe/Madrid')).date()
d = lambda n: (today + datetime.timedelta(days=n)).isoformat()

def fnv(text):
    h = 0x811c9dc5
    b = text.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i+1] << 8)
        h = (h * 0x01000193) & 0xffffffff
    return format(h, 'x')

seq = 100
def write_data(data):
    global seq
    seq += 1
    body = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
    env = '{"format":"stack-data","version":1,"seq":%d,"checksum":"%s","data":%s}' % (seq, fnv(body), body)
    open('/tmp/seed.json', 'w').write(env)
    adb('push', '/tmp/seed.json', '/data/local/tmp/seed.json', check=True)
    uid = sh(f'stat -c %u /data/data/{PKG}').strip()
    sh(f'mkdir -p /data/data/{PKG}/files; rm -f /data/data/{PKG}/files/stack-data*.json; cp /data/local/tmp/seed.json /data/data/{PKG}/files/stack-data.json; chown -R {uid}:{uid} /data/data/{PKG}/files; restorecon -R /data/data/{PKG}/files')

def native_sync():
    sh(f'am broadcast -n {PKG}/app.buckme.nativebridge.SyncReceiver'); time.sleep(4)

def notifications():
    out = sh('dumpsys notification --noredact')
    sec = out.split('Notification List:')[-1].split('mArchive')[0]
    recs = re.split(r'(?=NotificationRecord\()', sec)
    found = {}
    for r in recs:
        if f'pkg={PKG}' not in r: continue
        t = re.search(r'tag=(\S+)', r)
        # ranker_group es la cabecera de agrupación que añade Android por su cuenta
        if t and 'ranker_group' not in t.group(1): found[t.group(1).rstrip(':,')] = r
    return found

adb('root'); time.sleep(4); adb('wait-for-device')
sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0')
sh('svc power stayon true; input keyevent 82')
adb('install', '-r', sys.argv[1], check=True)
pk = sh(f'dumpsys package {PKG}')
check('El APK se instala en Android 14', 'versionName=1.1.0' in pk)
check('Sin permiso de Internet', 'android.permission.INTERNET' not in pk)
sh('cmd connectivity airplane-mode enable')

data = {
  'accounts': [{'id': 1, 'name': 'Banco prueba', 'type': 'bank', 'initial_cents': 123456, 'color': '#8B3DFF', 'icon': 'bank', 'created_at': d(-60), 'archived': 0}],
  'categories': [
    {'id': 1, 'name': 'Ocio', 'kind': 'expense', 'icon': 'bus', 'color': '#fff', 'archived': 0},
    {'id': 2, 'name': 'Comida', 'kind': 'expense', 'icon': 'bus', 'color': '#fff', 'archived': 0},
    {'id': 3, 'name': 'Trabajo', 'kind': 'income', 'icon': 'bus', 'color': '#fff', 'archived': 0}],
  'transactions': [
    {'id': 1, 'type': 'expense', 'amount_cents': 12000, 'concept': 'Cena', 'category_id': 1, 'account_id': 1, 'to_account_id': None, 'date': d(0), 'time': '00:01', 'description': '', 'scheduled_id': None, 'occurrence_date': None},
    {'id': 2, 'type': 'expense', 'amount_cents': 8500, 'concept': 'Super', 'category_id': 2, 'account_id': 1, 'to_account_id': None, 'date': d(0), 'time': '00:02', 'description': '', 'scheduled_id': None, 'occurrence_date': None},
    {'id': 3, 'type': 'income', 'amount_cents': 50000, 'concept': 'Curro', 'category_id': 3, 'account_id': 1, 'to_account_id': None, 'date': d(0), 'time': '00:03', 'description': '', 'scheduled_id': None, 'occurrence_date': None}],
  'goals': [{'id': 1, 'name': 'Viaje', 'description': '', 'target_cents': 10000, 'deadline': None, 'color': '#fff', 'icon': 'bus', 'created_at': d(-30)}],
  'contributions': [{'id': 1, 'goal_id': 1, 'account_id': 1, 'amount_cents': 10000, 'date': d(0), 'note': ''}],
  'scheduled': [
    {'id': 1, 'concept': 'Seguro', 'amount_cents': 4321, 'type': 'expense', 'category_id': 1, 'account_id': 1, 'start_date': d(3), 'frequency': 'once', 'next_index': 0, 'active': 1},
    {'id': 2, 'concept': 'Spotify', 'amount_cents': 1099, 'type': 'expense', 'category_id': 1, 'account_id': 1, 'start_date': d(5), 'frequency': 'monthly', 'next_index': 0, 'active': 1},
    {'id': 3, 'concept': 'Nomina', 'amount_cents': 150000, 'type': 'income', 'category_id': 3, 'account_id': 1, 'start_date': d(6), 'frequency': 'once', 'next_index': 0, 'active': 1},
    {'id': 4, 'concept': 'Alquiler', 'amount_cents': 30000, 'type': 'expense', 'category_id': 2, 'account_id': 1, 'start_date': d(-3), 'frequency': 'once', 'next_index': 0, 'active': 1}],
  'budgets': [{'id': 1, 'category_id': 1, 'limit_cents': 10000}, {'id': 2, 'category_id': 2, 'limit_cents': 10000}],
  'settings': {'currency': 'EUR', 'hide_balances': False, 'accent': '#8B3DFF', 'glow': True, 'biometric_lock': True,
    'widget_show_amounts': False, 'notif_enabled': True, 'notif_payment': True, 'notif_recurring': True, 'notif_income': True,
    'notif_pending': True, 'notif_budget_warn': True, 'notif_budget_over': True, 'notif_goals': True, 'notif_lead_days': 7, 'notif_hour': 8},
}
write_data(data)
sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS')
SECRETS = ['SALDO TOTAL', 'Banco prueba', 'Cena', '1.234']
def hidden(x): return x is not None and not any(s.lower() in x.lower() for s in SECRETS)

print('== 1. Sin biometría configurada', flush=True)
launch()
x = wait_for('Buck Me está bloqueada', 90)
shot('01-sin-biometria')
def texts(x): return ' | '.join(t for t in re.findall(r'(?:text|content-desc)="([^"]+)"', x or ''))[:900]
check('Arranca en la pantalla de bloqueo', x, texts(ui()))
time.sleep(4); x = ui()
print('   pantalla:', texts(x), flush=True)
check('Sin biometría: avisa de que hay que configurarla en Android', 'ajustes de Android' in x)
check('Sin biometría: no se ve ningún dato', hidden(x))
tap_text('Desbloquear'); time.sleep(3)
check('Sin biometría: pulsar Desbloquear no da acceso', hidden(ui()))
home()

print('== 2. Notificaciones', flush=True)
native_sync()
n = notifications()
open(f'{OUT}/notificaciones.txt', 'w').write('\n\n'.join(n.values()))
exp = {'pago puntual': f'up:1:{d(3)}', 'gasto recurrente': f'up:2:{d(5)}', 'ingreso previsto': f'up:3:{d(6)}',
       'movimiento pendiente': f'pending:4:{d(-3)}', 'presupuesto superado': f'over:1:{d(0)[:7]}',
       'presupuesto al 80 %': f'warn:2:{d(0)[:7]}', 'objetivo conseguido': 'goal-done:1:10000'}
for label, key in exp.items():
    check(f'Aviso de {label}', key in n, key)
check('Ningún aviso de más', set(n) == set(exp.values()), str(sorted(n)))
txt = '\n'.join(n.values())
check('Los avisos no contienen importes', not any(s in txt for s in ['€', '43,21', '120,00', '1500', '300,00']))
check('Los avisos son privados en la pantalla de bloqueo', n and all('PRIVATE' in r or 'vis=0' in r for r in n.values()))
native_sync(); native_sync()
check('Repetir la sincronización no duplica', set(notifications()) == set(exp.values()))
data['scheduled'] = [s for s in data['scheduled'] if s['id'] != 2]
write_data(data); native_sync()
check('Borrar un programado retira su aviso', f'up:2:{d(5)}' not in notifications())
data['scheduled'][0]['start_date'] = d(30)
write_data(data); native_sync()
m = notifications()
check('Cambiar la fecha de un pago retira el aviso antiguo y no lanza el nuevo antes de tiempo', f'up:1:{d(3)}' not in m and f'up:1:{d(30)}' not in m, str(sorted(m)))
check('Queda una alarma programada para el siguiente aviso', PKG in sh('dumpsys alarm'))
data['settings']['notif_enabled'] = False
write_data(data); native_sync()
check('Desactivar las notificaciones las retira todas', not notifications())
data['settings']['notif_enabled'] = True
write_data(data); native_sync()
check('Reactivarlas no repite las ya mostradas', not notifications(), str(sorted(notifications())))

print('== 3. Widgets (con la app cerrada y bloqueada)', flush=True)
sh(f'am force-stop {PKG}')
sh(f'appwidget grantbind --package {PKG} --user 0')
def widgets(name):
    sh(f'am start -W -n {PKG}/.WidgetHostActivity'); time.sleep(5)
    x = ui(); shot(name); return x
x = widgets('02-widgets-ocultos')
check('Los dos widgets se crean', 'Disponible' in x and 'Saldo total' in x and 'BIND FAILED' not in x)
check('Por defecto los importes salen como puntos', x.count('••••') >= 4 and '€' not in x)
data['settings']['widget_show_amounts'] = True
write_data(data); native_sync()
time.sleep(3); x = ui(); shot('03-widgets-visibles')
# total = 1234,56 - 120 - 85 + 500; disponible = total - 100
check('Widget: saldo total correcto', '1.529,56 €' in x)
check('Widget: saldo disponible correcto', '1.429,56 €' in x)
check('Widget: ingresos del mes correctos', '500,00 €' in x)
check('Widget: gastos del mes correctos', '205,00 €' in x)
check('Widget: muestra el siguiente programado', 'Alquiler' in x)
data['settings']['hide_balances'] = True
write_data(data); native_sync(); time.sleep(3); x = ui()
check('Widget: «Ocultar saldos» también los tapa', '1.529,56' not in x and '••••' in x)
data['settings']['hide_balances'] = False
data['settings']['widget_show_amounts'] = False
data['settings']['notif_enabled'] = False
write_data(data); native_sync(); time.sleep(3)
tap_text('Disponible'); time.sleep(8)
x = wait_for('Buck Me está bloqueada', 40); shot('04-desde-widget')
check('Tocar el widget abre Buck Me, y la abre bloqueada', x and hidden(x))
home()

print('== 4. Huella', flush=True)
sh(f'am force-stop {PKG}')
sh('locksettings set-pin 1111')
sh('am start -a android.settings.FINGERPRINT_ENROLL'); time.sleep(4)
enrolled = False
for i in range(40):
    x = ui()
    if re.search(r'Fingerprint added|added', x, re.I) and tap_text('Done|DONE'):
        enrolled = True; break
    if 'password_entry' in x or re.search(r'Re-enter your PIN|Enter your (device )?PIN|Confirm your PIN', x, re.I):
        sh('input text 1111'); time.sleep(1); sh('input keyevent 66'); time.sleep(3); continue
    if tap_text('I agree|I AGREE|Agree|More|MORE|Start|START|Continue|CONTINUE|Next|NEXT|Skip'):
        time.sleep(2); continue
    finger(1); time.sleep(1.5)
    if i % 10 == 9: shot(f'enrolando-{i}')
fp = sh('dumpsys fingerprint')
check('Huella de prueba registrada en el emulador', enrolled or re.search(r'"count":\s*[1-9]', fp), fp[:300])
home()
def locked_now(label, shotname=None):
    x = None
    for _ in range(8):
        x = ui()
        if 'Buck Me está bloqueada' in x or 'Desbloquear Buck Me' in x: break
        time.sleep(1.5)
    if shotname: shot(shotname)
    check(label, ('Buck Me está bloqueada' in x or 'Desbloquear Buck Me' in x) and hidden(x))
def unlock():
    for _ in range(5):
        x = ui()
        if 'SALDO TOTAL' in x: return x
        if 'Desbloquear Buck Me' not in x:
            tap_text('Desbloquear'); time.sleep(2)
        finger(1); time.sleep(4)
    return ui()

launch(); time.sleep(8)
locked_now('Con huella: arranca bloqueada', '05-bloqueada')
if 'Desbloquear Buck Me' not in ui(): tap_text('Desbloquear'); time.sleep(3)
check('Se muestra el diálogo biométrico de Android', 'Desbloquear Buck Me' in ui())
finger(9); time.sleep(3)
check('Una huella incorrecta no desbloquea', hidden(ui()))
if not tap_text('Cancelar'): sh('input keyevent 4')
time.sleep(3)
check('Cancelar la autenticación la deja bloqueada', hidden(ui()))
x = unlock(); shot('06-desbloqueada')
check('La huella correcta abre el dashboard', 'SALDO TOTAL' in x)
home(); launch(); time.sleep(3)
locked_now('Al volver de la pantalla de inicio está bloqueada', '07-vuelta')
x = unlock()
check('Se vuelve a desbloquear con la huella', 'SALDO TOTAL' in x)
sh('am start -a android.settings.SETTINGS'); time.sleep(5)
launch(); time.sleep(3)
locked_now('Al volver desde otra app está bloqueada')
x = unlock()
check('Desbloqueo tras cambiar de app', 'SALDO TOTAL' in x)

print('== 5. Ajustes dentro de la app', flush=True)
check('Se abre Configuración', tap_text('Configuración') and wait_for('Bloqueo biométrico', 15))
shot('08-ajustes')
check('Están las secciones de notificaciones y widgets', 'Activar notificaciones' in ui())
sh('input swipe 500 1800 500 700 400'); time.sleep(2)
check('Interruptor de importes del widget', 'Mostrar importes en los widgets' in ui())
shot('09-ajustes-2')

crash = sh(f'logcat -d -b crash')
open(f'{OUT}/crash.txt', 'w').write(crash)
check('Sin cierres inesperados de la app', PKG not in crash)
bad = [n for n, ok in results if not ok]
open(f'{OUT}/resultados.txt', 'w').write('\n'.join(('OK    ' if ok else 'FALLO ') + n for n, ok in results))
print(f'\n{len(results)-len(bad)}/{len(results)} comprobaciones correctas', flush=True)
sys.exit(1 if bad else 0)
