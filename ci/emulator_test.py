"""Pruebas de Buck Me en un Android real emulado (API 34). Uso: emulator_test.py <apk>"""
import copy, datetime, json, os, re, subprocess, sys, time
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
        time.sleep(1.5)
    print('   (uiautomator no devolvió la pantalla)', x[:160].strip(), flush=True)
    return ''
def shot(name):
    with open(f'{OUT}/{name}.png', 'wb') as f:
        subprocess.run(['adb', 'exec-out', 'screencap', '-p'], stdout=f)
def wait_for(text, t=40):
    end = time.time() + t
    while True:
        x = ui()
        if text.lower() in x.lower(): return x
        if "isn't responding" in x:
            print('   aviso de Android (otra app no responde): se pulsa Esperar', flush=True)
            tap_text('Wait|Esperar'); time.sleep(3); continue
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

def humo_se_mueve(name, box):
    """Dos capturas separadas 7 s: en una zona sin contenido, los píxeles tienen que cambiar."""
    from PIL import Image, ImageChops, ImageStat
    shot('humo-a'); time.sleep(7); shot(f'humo-b-{name.split()[-1]}')
    a, b = [Image.open(f'{OUT}/{k}.png').convert('L').crop(box) for k in ('humo-a', f'humo-b-{name.split()[-1]}')]
    diff = ImageStat.Stat(ImageChops.difference(a, b)).mean[0]
    check(f'Fondo animado en {name}', diff > 0.4, f'cambio medio {diff:.2f}')
    if 'bloqueo' not in name:  # el bloqueo es morado a propósito; su color se comprueba aparte
        check(f'Fondo oscuro en {name}', ImageStat.Stat(b).mean[0] < 75, f'brillo medio {ImageStat.Stat(b).mean[0]:.1f}')

def con_animaciones(name, box, huella=False):
    """El humo respeta «sin animaciones» de Android (que las pruebas dejan puesto, porque
    uiautomator no puede leer la pantalla mientras algo se mueve sin parar).
    Aquí se activan solo el rato de comparar capturas, que no necesitan uiautomator."""
    sh('settings put global transition_animation_scale 1')
    home(); launch(); time.sleep(8)
    if huella: finger(1); time.sleep(5)
    humo_se_mueve(name, box)
    sh('settings put global transition_animation_scale 0')
    home(); launch(); time.sleep(8)
    if huella: finger(1); time.sleep(5)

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
sh('settings put global hide_error_dialogs 1')  # el launcher del emulador a veces tarda en arrancar y Android avisa de que «no responde»
old_data = {
  'accounts': [{'id': 1, 'name': 'Cuenta antigua', 'type': 'bank', 'initial_cents': 777, 'color': '#fff', 'icon': 'bank', 'created_at': d(-9), 'archived': 0}],  # sin «position», como en las versiones anteriores
  'categories': [], 'transactions': [], 'goals': [], 'contributions': [], 'scheduled': [], 'budgets': [], 'settings': {'currency': 'EUR'}}
adb('install', sys.argv[2], check=True)
check('La 1.1.0 está instalada', 'versionName=1.1.0' in sh(f'dumpsys package {PKG}'))
write_data(old_data)
before = sh(f'cat /data/data/{PKG}/files/stack-data.json')
adb('install', '-r', sys.argv[1], check=True)
pk = sh(f'dumpsys package {PKG}')
check('La 1.4.0 se instala encima de la 1.1.0', 'versionName=1.4.0' in pk)
check('La actualización conserva el archivo de datos intacto', 'Cuenta antigua' in before and sh(f'cat /data/data/{PKG}/files/stack-data.json') == before)
check('Sin permiso de Internet', 'android.permission.INTERNET' not in pk)
sh('cmd connectivity airplane-mode enable')

data = {
  'accounts': [{'id': 1, 'name': 'Banco prueba', 'type': 'bank', 'initial_cents': 123456, 'color': '#8B3DFF', 'icon': 'bank', 'created_at': d(-60), 'archived': 0, 'position': 0}],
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
    'accounts_sort': 'custom', 'sound_enabled': True, 'sound_volume': 60, 'notif_enabled': True, 'notif_payment': True, 'notif_recurring': True, 'notif_income': True,
    'notif_pending': True, 'notif_budget_warn': True, 'notif_budget_over': True, 'notif_goals': True, 'notif_lead_days': 7, 'notif_hour': 8},
}
write_data(data)
sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS')
SECRETS = ['Saldo total', 'Banco prueba', 'Cena', '1.234']
def hidden(x): return x is not None and not any(s.lower() in x.lower() for s in SECRETS)

print('== 1. Sin biometría configurada', flush=True)
launch()
x = wait_for('Buck Me está bloqueada', 90)
shot('01-sin-biometria')
def texts(x): return ' | '.join(t for t in re.findall(r'(?:text|content-desc)="([^"]+)"', x or ''))[:900]
check('Arranca en la pantalla de bloqueo', x, texts(ui()))
if not x:
    print(sh('logcat -d -b crash')[-9000:])
    print('\n'.join(l for l in sh('logcat -d').splitlines() if re.search(r'ReactNative|AndroidRuntime|FATAL|stackfinance', l))[-6000:], flush=True)
    sys.exit(1)
time.sleep(4); x = ui()
if "isn't responding" in x:
    tap_text('Wait|Esperar'); time.sleep(3); x = ui()
print('   pantalla:', texts(x), flush=True)
check('Sin biometría: avisa de que hay que configurarla en Android', 'ajustes de Android' in x)
check('Sin biometría: no se ve ningún dato', hidden(x))
con_animaciones('la pantalla de bloqueo', (0, 200, 60, 2000))
shot('01b-bloqueo-morado')
from PIL import Image, ImageStat
r, g, b = ImageStat.Stat(Image.open(f'{OUT}/01b-bloqueo-morado.png').convert('RGB')).mean
check('El bloqueo tiene fondo morado', b > g * 1.6 and b > r * 1.2 and r > g, f'RGB medio {r:.0f}/{g:.0f}/{b:.0f}')
check('El bloqueo muestra el icono de huella', 'Huella dactilar' in ui())
tap_text('Desbloquear'); time.sleep(3)
check('Sin biometría: pulsar Desbloquear no da acceso', hidden(ui()))
home()

TABS = ['Home', 'Accounts', 'Activity', 'Savings', 'Plans', 'Analytics']
def nodes(x=None):
    out = []
    for n in re.finditer(r'<node [^>]*>', x or ui()):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', n.group(0)))
        b = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', a.get('bounds', ''))
        if b: a['box'] = tuple(map(int, b.groups())); out.append(a)
    return out
def current():
    sel = [n['content-desc'] for n in nodes() if n.get('content-desc') in TABS and n.get('selected') == 'true']
    return sel[0] if len(sel) == 1 else str(sel)
def swipe_to(args, expected):
    """Hace el gesto; si la pantalla no cambia, lo repite (hasta 3 veces) y anota cuántos hicieron falta."""
    before = current()
    for attempt in range(1, 4):
        sh('input swipe ' + args); t0 = time.time(); time.sleep(1.5)
        while current() == before and time.time() - t0 < 6: time.sleep(0.8)
        if current() != before: break
    print(f'   gesto hacia {expected}: intentos {attempt}, ahora en {current()}', flush=True)
def left(expected=None):
    if expected: swipe_to('950 330 100 330 300', expected)
    else: sh('input swipe 950 330 100 330 180'); time.sleep(2.5)
def right(expected=None):
    if expected: swipe_to('100 330 950 330 300', expected)
    else: sh('input swipe 100 330 950 330 180'); time.sleep(2.5)
def tap_last(label, lim=99999):
    c = [n for n in nodes() if label in (n.get('text'), n.get('content-desc')) and n['box'][3] > n['box'][1] and (n['box'][1] + n['box'][3]) // 2 < lim]
    if not c: return False
    a, b, x2, y2 = c[-1]['box']; sh(f'input tap {(a+x2)//2} {(b+y2)//2}'); time.sleep(2.5); return True
def press(label, scroll=4):
    # Los gastos de un plan pueden quedar tapados por el botón fijo «Añadir gasto»:
    # solo se toca lo que se ve de verdad.
    lim = 2000 if label.startswith(('Editar ', 'Bajar ', 'Subir ', 'Marcar como realizado: ', 'Realizado: ')) else 99999
    for _ in range(scroll + 1):
        if tap_last(label, lim): return True
        sh('input swipe 540 1700 540 900 500'); time.sleep(1.5)
    print('   no encontrado:', label, '| pantalla:', texts(ui())); return False


print('== 2. Notificaciones', flush=True)
native_sync()
n = notifications()
for _ in range(6):
    if len(n) >= 7: break
    time.sleep(3); n = notifications()
    print('   reintento de lectura de avisos:', len(n), flush=True)
open(f'{OUT}/notificaciones.txt', 'w').write('\n\n'.join(n.values()))
if not n:
    print('   DEBUG avisos:', sh('logcat -d -s BuckMe:*')[-3000:], flush=True)
    print('   DEBUG datos:', sh(f'ls -la /data/data/{PKG}/files; head -c 300 /data/data/{PKG}/files/stack-data.json'), flush=True)
    raw = sh('dumpsys notification --noredact'); print('   DEBUG dumpsys:', len(raw), raw.count('NotificationRecord'), raw.count(PKG), flush=True)
    print('   DEBUG notif:', sh('dumpsys notification | grep -i "stackfinance" | head -5'), flush=True)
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

print('== 3. Widgets por cuenta (con la app cerrada y bloqueada)', flush=True)
sh(f'am force-stop {PKG}')
sh(f'appwidget grantbind --package {PKG} --user 0')
def widgets(name, specs=None):
    extra = f"--es specs '{specs}' --ez reset true " if specs else ''
    sh(f'am start -S -W {extra}-n {PKG}/.WidgetHostActivity'); time.sleep(5)
    x = ui(); shot(name); return x
def tx(i, kind, cents, acc, day=0):
    return {'id': i, 'type': kind, 'amount_cents': cents, 'concept': f'Prueba {i}', 'category_id': 1, 'account_id': acc, 'to_account_id': None, 'date': d(day), 'time': '00:05', 'description': '', 'scheduled_id': None, 'occurrence_date': None}
wd = copy.deepcopy(data)
wd['accounts'] += [
  {'id': 2, 'name': 'Efectivo', 'type': 'cash', 'initial_cents': 8550, 'color': '#34D399', 'icon': 'cash', 'created_at': d(-60), 'archived': 0, 'position': 1},
  {'id': 3, 'name': 'Ahorro', 'type': 'savings', 'initial_cents': 300000, 'color': '#60A5FA', 'icon': 'piggy-bank', 'created_at': d(-60), 'archived': 0, 'position': 2}]
write_data(wd); native_sync()
# Tres widgets pequeños (uno por cuenta; el tercero sin importe) y uno mediano para Efectivo.
x = widgets('02-widgets-por-cuenta', 'S:1:1:1;S:2:1:1;S:3:1:0;M:2:1:1')
check('Los cuatro widgets se crean', 'BIND FAILED' not in x and 'Banco prueba' in x and 'Efectivo' in x and 'Ahorro' in x, texts(x))
check('Cada widget enseña el saldo de SU cuenta', '1.529,56 €' in x and '85,50 €' in x, texts(x))
check('Con «mostrar importe» desactivado se ve ••••', '3.000,00' not in x and '••••' in x)
check('Ningún widget enseña el total global', 'Saldo total' not in x and '4.615,06' not in x and '1.615,06' not in x)
check('El widget mediano da ingresos, gastos y próximo de su cuenta', 'Ingresos del mes' in x and 'Gastos del mes' in x and 'Sin pagos ni ingresos programados' in x)
# Un gasto nuevo de 10 € en Efectivo: solo cambia el widget de Efectivo.
wd['transactions'].append(tx(10, 'expense', 1000, 2))
write_data(wd); native_sync(); time.sleep(3); x = ui(); shot('03-widgets-actualizados')
check('Un gasto actualiza solo el widget de su cuenta', '75,50 €' in x and '85,50 €' not in x and '1.529,56 €' in x, texts(x))
wd['transactions'].append(tx(11, 'income', 2500, 2))
wd['transactions'].append({**tx(12, 'expense', 500, 1), 'type': 'transfer', 'to_account_id': 2})
write_data(wd); native_sync(); time.sleep(3); x = ui()
# 85,50 - 10 + 25 + 5 (transferencia recibida) = 105,50; Banco: 1.529,56 - 5 = 1.524,56
check('Ingresos y transferencias también se reflejan', '105,50 €' in x and '1.524,56 €' in x, texts(x))
wd['transactions'] = [t for t in wd['transactions'] if t['id'] != 10]
write_data(wd); native_sync(); time.sleep(3); x = ui()
check('Borrar un movimiento también actualiza el widget', '115,50 €' in x, texts(x))
wd['settings']['hide_balances'] = True
write_data(wd); native_sync(); time.sleep(3); x = ui()
check('«Ocultar saldos» tapa también los widgets', '115,50' not in x and '1.524,56' not in x and '••••' in x)
wd['settings']['hide_balances'] = False
wd['accounts'][2]['archived'] = 1
wd['accounts'] = [a for a in wd['accounts'] if a['id'] != 2]
wd['transactions'] = [t for t in wd['transactions'] if t['account_id'] != 2 and t.get('to_account_id') != 2]
write_data(wd); native_sync(); time.sleep(3); x = ui(); shot('03b-cuentas-no-disponibles')
check('Cuenta archivada o borrada: el widget lo avisa y pide elegir otra', x.count('Cuenta no disponible') >= 3 and 'Toca para elegir otra cuenta' in x, texts(x))
check('Esos widgets no saltan a otra cuenta ni enseñan importes ajenos', '3.000,00' not in x and 'Ahorro' not in x.replace('Cuenta no disponible', ''), texts(x))
check('El widget de Banco prueba sigue en su cuenta', 'Banco prueba' in x and '1.529,56 €' in x, texts(x))
# Configuración real de un widget nuevo.
wd['accounts'] = [a for a in wd['accounts'] if a['id'] != 2]
wd['accounts'] += [{'id': 4, 'name': 'Efectivo', 'type': 'cash', 'initial_cents': 8550, 'color': '#34D399', 'icon': 'cash', 'created_at': d(-60), 'archived': 0, 'position': 3}]
write_data(wd); native_sync()
x = widgets('04-widget-sin-configurar', 'S:0')
check('Un widget nuevo pide elegir cuenta', 'Toca para elegir una cuenta' in x and '€' not in x, texts(x))
wid = re.search(r'WID (\d+)', x)
sh(f'am start -a android.appwidget.action.APPWIDGET_CONFIGURE --ei appWidgetId {wid.group(1) if wid else 0} -n {PKG}/app.buckme.nativebridge.WidgetConfigActivity')
x = wait_for('Configurar widget', 15) or ''; shot('05-configurar-widget')
check('Se abre la configuración del widget', 'Configurar widget' in x, texts(x))
check('Lista las cuentas activas (sin archivadas) y ningún importe', 'Banco prueba' in x and 'Efectivo' in x and 'Ahorro' not in x and '€' not in x, texts(x))
tap_text('Efectivo'); time.sleep(1)
tap_text('Mostrar el importe'); time.sleep(1)
tap_text('Guardar'); time.sleep(3)
sh(f'am start -S -W -n {PKG}/.WidgetHostActivity'); time.sleep(5)
x = ui(); shot('06-widget-configurado')
check('Tras configurarlo enseña la cuenta elegida con el importe oculto', 'Efectivo' in x and '••••' in x and '85,50' not in x, texts(x))
data['settings']['notif_enabled'] = False
write_data(data); native_sync(); time.sleep(2)
x = widgets('07-widget-banco', 'S:1:1:1')
tap_text('Banco prueba'); time.sleep(8)
x = wait_for('Buck Me está bloqueada', 40); shot('08-desde-widget')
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
        if 'Saldo total' in x: return x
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
check('La huella correcta abre el dashboard', 'Saldo total' in x)
home(); launch(); time.sleep(3)
locked_now('Al volver de la pantalla de inicio está bloqueada', '07-vuelta')
x = unlock()
check('Se vuelve a desbloquear con la huella', 'Saldo total' in x)
sh('am start -a android.settings.SETTINGS'); time.sleep(5)
launch(); time.sleep(3)
locked_now('Al volver desde otra app está bloqueada')
x = unlock()
check('Desbloqueo tras cambiar de app', 'Saldo total' in x)

print('== 5. Ajustes dentro de la app', flush=True)
check('Se abre Configuración', tap_text('Configuración') and wait_for('Bloqueo biométrico', 15))
shot('08-ajustes')
for _ in range(6):
    if 'Efectos de sonido' in ui(): break
    sh('input swipe 500 1800 500 900 400'); time.sleep(1.5)
x = ui(); shot('09-ajustes-2')
check('Ajustes: sección Sonidos con interruptor y volumen', 'Efectos de sonido' in x and 'Volumen de los efectos' in x, texts(x))
def sound_on():
    return json.loads(sh(f'cat /data/data/{PKG}/files/stack-data.json'))['data']['settings'].get('sound_enabled')
check('Los sonidos vienen activados', sound_on() is True)
tap_last('Efectos de sonido'); time.sleep(2.5)
check('Desactivar los efectos se guarda', sound_on() is False)
sh('logcat -c'); tap_last('Ocultar saldos'); time.sleep(1.5); tap_last('Ocultar saldos'); time.sleep(1.5)
check('Con los efectos desactivados no suena nada', '[sfx]' not in sh('logcat -d -s ReactNativeJS:*'))
print('   estado antes de reactivar:', sound_on(), texts(ui())[:200], flush=True)
sh('logcat -c'); ok_tap = tap_last('Efectos de sonido'); time.sleep(3)
check('Volver a activarlos se guarda', ok_tap and sound_on() is True, f'tap={ok_tap} sound_on={sound_on()}')
lg = sh('logcat -d -s ReactNativeJS:*')
check('Al activarlos suena la confirmación', "'confirm'" in lg or "'tap'" in lg, lg[-300:])

print('== 6. Deslizar entre pantallas', flush=True)
sh('input keyevent 4'); time.sleep(2)
sh(f'dumpsys gfxinfo {PKG} reset')
check('Se empieza en Home', current() == 'Home', current())
x = ui(); shot('09b-home-tarjeta')
check('Home: la tarjeta muestra «Saldo total» y la cifra', 'Saldo total' in x and '1.529,56' in x)
for t in TABS[1:]:
    left(t); check(f'Deslizar a la izquierda lleva a {t}', current() == t, current())
g = sh(f'dumpsys gfxinfo {PKG}')
print('   gfxinfo:', ' | '.join(l.strip() for l in g.splitlines() if re.search(r'Total frames|Janky|50th|90th|95th|99th', l)), flush=True)
left(); check('En la última pantalla no hay más', current() == 'Analytics', current())
chip = [n for n in nodes() if n.get('text') == 'Semana']
if chip:
    a, b, x2, y2 = chip[0]['box']; y = (b + y2) // 2
    sh(f'input swipe 150 {y} 900 {y} 500'); time.sleep(2.5)
    check('Arrastrar la fila de periodos no cambia de pantalla', current() == 'Analytics', current())
else:
    check('Se encuentra la fila de periodos', False)
for t in reversed(TABS[:-1]):
    right(t); check(f'Deslizar a la derecha vuelve a {t}', current() == t, current())
right(); check('En la primera pantalla no hay anterior', current() == 'Home', current())
sh('input swipe 600 330 540 330 700'); time.sleep(2)
check('Un movimiento pequeño no cambia de pantalla', current() == 'Home', current())
sh('input swipe 540 1800 500 800 400'); time.sleep(2)
check('El scroll vertical no cambia de pantalla', current() == 'Home', current())
tap_last('Activity')
check('La barra inferior sigue funcionando', current() == 'Activity', current())
left('Savings'); check('Barra y gesto van sincronizados', current() == 'Savings', current())
tap_last('Nuevo movimiento')
check('El botón + sigue funcionando', 'Transferencia' in ui())
sh('input keyevent 4'); time.sleep(2)
home(); launch(); time.sleep(5)
if not tap_text('Cancelar'): sh('input keyevent 4')
time.sleep(2)
sh('input swipe 950 1200 100 1200 180'); time.sleep(2)
x = ui()
check('Bloqueada: deslizar no da acceso a ninguna pantalla', hidden(x) and 'Savings' not in x and 'Plans' not in x)
unlock_any = None
for _ in range(6):
    if current() in TABS: break
    if 'Desbloquear Buck Me' not in ui(): tap_text('Desbloquear'); time.sleep(2)
    finger(1); time.sleep(4)
check('Tras desbloquear sigue en la misma pantalla', current() == 'Savings', current())

print('== 7. Planes de gasto', flush=True)
def device_data():
    return json.loads(sh(f'cat /data/data/{PKG}/files/stack-data.json'))['data']
def balance(s):
    t = sum(a['initial_cents'] for a in s['accounts'])
    return t + sum(x['amount_cents'] * {'income': 1, 'expense': -1}.get(x['type'], 0) for x in s['transactions'])
def open_app():
    launch(); time.sleep(6)
    for _ in range(6):
        if current() in TABS: return True
        if 'Desbloquear Buck Me' not in ui(): tap_text('Desbloquear'); time.sleep(2)
        finger(1); time.sleep(4)
    return False
def item(i, concept, cents):
    return {'id': i, 'plan_id': 1, 'concept': concept, 'category_id': 1, 'estimated_cents': cents, 'real_cents': None, 'date': None, 'notes': '', 'done': 0, 'position': i, 'transaction_id': None, 'tx_owned': 0}
def plan(i, name, a, b, budget):
    return {'id': i, 'name': name, 'description': '', 'kind': 'trip', 'start_date': a, 'end_date': b, 'budget_cents': budget, 'notes': '', 'status': 'auto', 'created_at': d(-40)}
data['plans'] = [plan(1, 'Valencia', d(0), d(2), 20000), plan(2, 'Cumple', d(-20), d(-18), 5000)]
data['plan_items'] = [item(1, 'Transporte', 4000), item(2, 'Hotel', 7000), item(3, 'Comida', 4500), item(4, 'Actividades', 2500), item(5, 'Compras', 2000),
                      {**item(6, 'Tarta', 9000), 'plan_id': 2}]
sh(f'am force-stop {PKG}'); write_data(data)
bal0, tx0 = balance(data), len(data['transactions'])
check('Se abre con los planes guardados', open_app())
tap_last('Plans'); time.sleep(2)
x = ui(); shot('10-planes')
check('La lista muestra los planes con estado', all(t in x for t in ['Valencia', 'Cumple', 'En curso', 'Finalizado']))
check('La tarjeta muestra tope y estimado', '200,00' in x)
tap_last('Finalizados'); x = ui()
check('Filtro Finalizados', 'Cumple' in x and 'Valencia' not in x)
tap_last('En curso' if False else 'Todos')
press('Valencia', 0); x = ui(); shot('11-plan')
check('El plan muestra resumen y pendientes', 'Total estimado' in x and '5 pendientes' in x)
check('Sin gastos reales, el total gastado es cero', '0,00 €' in x)
check('Crear estimaciones no cambia el saldo', balance(device_data()) == bal0)
check('Se abre «marcar como realizado»', press('Marcar como realizado: Transporte') and 'Gastado realmente' in ui())
tap_last('Gastado realmente'); 
sh('input keyevent 123'); sh('input keyevent 67 67 67 67 67 67 67 67'); sh('input text 35'); time.sleep(1.5)
if 'mInputShown=true' in sh('dumpsys input_method'): sh('input keyevent 4'); time.sleep(2)
check('Opción de registrar como movimiento', press('¿Registrarlo en tus cuentas?') and tap_last('Registrar como gasto real'))
x = ui(); shot('12-registrar')
check('Permite elegir la cuenta', 'Cuenta desde la que has pagado'.upper() in x.upper() and 'Banco prueba' in x)
check('Se guarda', press('Marcar como realizado'))
time.sleep(2)
s = device_data(); i1 = [i for i in s['plan_items'] if i['id'] == 1][0]
check('Se crea exactamente un movimiento', len(s['transactions']) == tx0 + 1, str(len(s['transactions'])))
check('El gasto queda realizado y vinculado, con 35 €', i1['done'] == 1 and i1['real_cents'] == 3500 and i1['transaction_id'], str(i1))
check('El saldo baja exactamente 35 €', balance(s) == bal0 - 3500)
x = ui(); shot('13-plan-realizado')
check('El resumen se recalcula', '4 pendientes' in x and '1 realizado' in x and 'menos de lo previsto' in x)
check('Se reabre el gasto ya registrado', press('Realizado: Transporte') and 'Vinculado a un movimiento real' in ui())
press('Guardar cambios')
check('Guardar otra vez no duplica el movimiento', len(device_data()['transactions']) == tx0 + 1)
sh('input keyevent 4'); time.sleep(2)
sh('input swipe 540 700 540 2000 300'); time.sleep(1)
tap_last('Plans'); time.sleep(1)
press('Cumple', 1); x = ui(); shot('14-aviso-presupuesto')
check('Advertencia cuando lo estimado supera el máximo', 'Lo estimado supera tu tope' in x)
sh(f'am force-stop {PKG}')
check('Se reabre la app tras cerrarla del todo', open_app())
tap_last('Plans'); time.sleep(2); press('Valencia', 0); x = ui()
check('Los planes persisten tras reiniciar', '4 pendientes' in x and '1 realizado' in x)

print('== 8. Desglose de un plan, creado a mano en la app', flush=True)
def fields():
    return [n for n in nodes() if n.get('class') == 'android.widget.EditText']
def hide_keyboard():
    if 'mInputShown=true' in sh('dumpsys input_method'): sh('input keyevent 4'); time.sleep(2)
def type_in(i, text, clear=False):
    f = fields()
    if len(f) <= i: print('   sin campo', i, texts(ui())); return False
    a, b, x2, y2 = f[i]['box']; sh(f'input tap {(a+x2)//2} {(b+y2)//2}'); time.sleep(1.5)
    if clear: sh('input keyevent 123'); sh('input keyevent ' + ' '.join(['67'] * 12))
    sh('input text ' + text.replace(' ', '%s')); time.sleep(1.2)
    hide_keyboard(); return True
def add(name, amount, cat=None, new=None):
    ok = press('Añadir gasto', 0) and type_in(0, name) and type_in(1, amount)
    if cat: ok = ok and press(cat)
    if new:
        ok = ok and press('Nueva categoría') and type_in(2, new) and press('Crear categoría')
    ok = ok and press('Guardar gasto', 6)
    time.sleep(1.5); return ok
def trip():
    s = device_data()
    return s, sorted([i for i in s['plan_items'] if i['plan_id'] == 3], key=lambda i: i['position'])
s = device_data()
s['plans'].append(plan(3, 'Escapada', d(0), d(3), None))
sh(f'am force-stop {PKG}'); write_data(s)
bal1, tx1 = balance(s), len(s['transactions'])
check('Se abre con un plan vacío', open_app())
tap_last('Plans'); time.sleep(2); press('Escapada', 2); x = ui(); shot('15-plan-vacio')
check('El botón Añadir gasto se ve sin hacer scroll', 'Añadir gasto' in x and 'Todavía no has apuntado' in x)
check('Gasto 1, creando una categoría propia', add('Ida', '10', new='Gasolina'))
s, it = trip()
g = [c for c in s['categories'] if c['name'] == 'Gasolina']
check('La categoría propia se guarda y se asigna', g and len(it) == 1 and it[0]['category_id'] == g[0]['id'], str(it))
check('Gasto 2', add('Vuelta', '10'))
check('Gasto 3', add('Cena', '40', cat='Comida'))
check('Gasto 4', add('Museo', '20', cat='Ocio'))
check('Gasto 5', add('Regalos', '15'))
check('Gasto 6, con la categoría sugerida Alojamiento', add('Hotel', '50', cat='Alojamiento'))
s, it = trip(); x = ui(); shot('16-plan-145')
check('Se guardan los seis gastos por separado', [i['concept'] for i in it] == ['Ida', 'Vuelta', 'Cena', 'Museo', 'Regalos', 'Hotel'], str(it))
check('El total del plan se calcula solo: 145 €', '145,00' in x and '6 pendientes' in x, texts(x))
check('Alojamiento existe como categoría', any(c['name'] == 'Alojamiento' for c in s['categories']))
ok = press('Editar Cena', 2) and type_in(1, '35', clear=True) and press('Guardar cambios', 6)
time.sleep(1.5); s, it = trip(); x = ui()
check('Editar 40 → 35 baja el total a 140 €', ok and sum(i['estimated_cents'] for i in it) == 14000 and '140,00' in x, texts(x))
ok = press('Editar Regalos', 3) and press('Eliminar gasto', 6) and press('Eliminar', 0)
time.sleep(1.5); s, it = trip(); x = ui()
check('Eliminar un gasto de 15 € deja el total en 125 €', ok and len(it) == 5 and sum(i['estimated_cents'] for i in it) == 12500)
sh('input swipe 540 700 540 2000 300'); time.sleep(1.5)
ok = press('Editar Museo', 3) and type_in(2, '17') and press('Guardar cambios', 6)
end = time.time() + 12
while 'Editar gasto' in ui() and time.time() < end: time.sleep(1)
if 'Editar gasto' in ui():
    print('   la hoja seguía abierta tras 12 s: segundo toque en Guardar cambios', flush=True)
    print('   nodos Guardar:', [(n.get('class'), n.get('bounds'), n.get('clickable'), n.get('enabled')) for n in nodes() if 'Guardar' in (n.get('text') or n.get('content-desc') or '')], flush=True)
    print('   JS:', ' // '.join(l[-200:] for l in sh('logcat -d -s ReactNativeJS:*').splitlines()[-12:]), flush=True)
    ok = press('Guardar cambios', 6); time.sleep(3)
time.sleep(1.5); s, it = trip()
m = [i for i in it if i['concept'] == 'Museo'][0]
check('Poner el importe real desde el propio gasto lo marca como realizado', ok and m['done'] == 1 and m['real_cents'] == 1700, str(m))
sh('input swipe 540 700 540 2000 300'); sh('input swipe 540 700 540 2000 300'); time.sleep(1.5)
ok = press('Cambiar orden', 0) and press('Bajar Ida', 2)
time.sleep(1.5); s, it = trip()
check('Se pueden reordenar los gastos', ok and [i['concept'] for i in it][:2] == ['Vuelta', 'Ida'], str([i['concept'] for i in it]))
check('Nada de esto toca el saldo ni crea movimientos', balance(s) == bal1 and len(s['transactions']) == tx1)
sh(f'am force-stop {PKG}')
check('Se reabre tras montar el plan', open_app())
tap_last('Plans'); time.sleep(2); press('Escapada', 2); x = ui(); shot('17-plan-persistido')
check('El desglose sigue completo tras cerrar la app', '5 gastos' in x and '125,00' in x, texts(x))

print('== 9. Orden de las cuentas', flush=True)
sh(f'am force-stop {PKG}')
od = copy.deepcopy(data)
od['plans'] = []; od['plan_items'] = []
od['accounts'] = [
  {'id': 1, 'name': 'Banco prueba', 'type': 'bank', 'initial_cents': 123456, 'color': '#8B3DFF', 'icon': 'bank', 'created_at': d(-60), 'archived': 0, 'position': 0},
  {'id': 2, 'name': 'Efectivo', 'type': 'cash', 'initial_cents': 8550, 'color': '#34D399', 'icon': 'cash', 'created_at': d(-60), 'archived': 0, 'position': 1},
  {'id': 3, 'name': 'Ahorro', 'type': 'savings', 'initial_cents': 300000, 'color': '#60A5FA', 'icon': 'piggy-bank', 'created_at': d(-60), 'archived': 0, 'position': 2}]
od['transactions'] = []; od['scheduled'] = []; od['contributions'] = []; od['goals'] = []; od['budgets'] = []
od['settings']['accounts_sort'] = 'custom'
write_data(od)
NAMES = ['Banco prueba', 'Efectivo', 'Ahorro']
def order_on_screen():
    ys = {}
    for n in nodes():
        t = n.get('text') or n.get('content-desc')
        if t in NAMES and n['box'][3] > n['box'][1]: ys[t] = ys.get(t, n['box'][1])
    return [k for k, _ in sorted(ys.items(), key=lambda kv: kv[1])]
def saved_order():
    s = device_data()
    return [a['name'] for a in sorted(s['accounts'], key=lambda a: a['position'])], s['settings']['accounts_sort']
check('Se abre con las cuentas guardadas', open_app())
tap_last('Accounts'); time.sleep(2.5)
shot('20-cuentas')
check('Orden personalizado: el guardado', order_on_screen() == ['Banco prueba', 'Efectivo', 'Ahorro'], str(order_on_screen()))
tap_last('Mayor saldo'); time.sleep(2)
check('Mayor saldo primero', order_on_screen() == ['Ahorro', 'Banco prueba', 'Efectivo'] and saved_order()[1] == 'balance_desc', str(order_on_screen()))
tap_last('Menor saldo'); time.sleep(2)
check('Menor saldo primero', order_on_screen() == ['Efectivo', 'Banco prueba', 'Ahorro'] and saved_order()[1] == 'balance_asc', str(order_on_screen()))
tap_last('Personalizado'); time.sleep(2)
check('Volver a Personalizado respeta el orden propio', order_on_screen() == NAMES and saved_order()[1] == 'custom', str(order_on_screen()))
box = {(n.get('text') or n.get('content-desc')): n['box'] for n in nodes() if (n.get('text') or n.get('content-desc')) in NAMES and n['box'][3] > n['box'][1]}
x0 = 400; y0 = (box['Banco prueba'][1] + box['Banco prueba'][3]) // 2; y1 = box['Ahorro'][3] + 60
sh(f'input motionevent DOWN {x0} {y0}'); time.sleep(0.9)
steps = 14
for i in range(1, steps + 1):
    sh(f'input motionevent MOVE {x0} {y0 + (y1 - y0) * i // steps}'); time.sleep(0.08)
sh(f'input motionevent UP {x0} {y1}'); time.sleep(2.5)
shot('21-cuentas-arrastradas')
check('Mantener pulsado y arrastrar reordena las cuentas', order_on_screen() == ['Efectivo', 'Ahorro', 'Banco prueba'], str(order_on_screen()))
check('Arrastrar no cambia de pantalla', current() == 'Accounts', current())
check('El orden arrastrado se guarda', saved_order() == (['Efectivo', 'Ahorro', 'Banco prueba'], 'custom'), str(saved_order()))
sh(f'am force-stop {PKG}')
check('Se reabre tras cerrar la app', open_app())
tap_last('Accounts'); time.sleep(2.5)
check('El orden personalizado sigue tras reiniciar', order_on_screen() == ['Efectivo', 'Ahorro', 'Banco prueba'], str(order_on_screen()))
od['transactions'] = [{'id': 1, 'type': 'expense', 'amount_cents': 299000, 'concept': 'Compra grande', 'category_id': 1, 'account_id': 3, 'to_account_id': None, 'date': d(0), 'time': '00:01', 'description': '', 'scheduled_id': None, 'occurrence_date': None}]
sh(f'am force-stop {PKG}')
od['accounts'] = [{**a, 'position': {'Efectivo': 0, 'Ahorro': 1, 'Banco prueba': 2}[a['name']]} for a in od['accounts']]
write_data(od)
check('Se reabre con los saldos cambiados', open_app())
tap_last('Accounts'); time.sleep(2.5)
check('Cambiar los saldos no mueve el orden personalizado', order_on_screen() == ['Efectivo', 'Ahorro', 'Banco prueba'], str(order_on_screen()))
tap_last('Mayor saldo'); time.sleep(2)
check('Con orden por saldo, el nuevo saldo reordena', order_on_screen() == ['Banco prueba', 'Efectivo', 'Ahorro'], str(order_on_screen()))
left('Activity'); check('Tras todo esto, deslizar entre pantallas sigue funcionando', current() == 'Activity', current())

sh('input keyevent 4'); time.sleep(2)
con_animaciones('las pestañas', (0, 300, 40, 2000), huella=True)

crash = sh(f'logcat -d -b crash')
open(f'{OUT}/crash.txt', 'w').write(crash)
check('Sin cierres inesperados de la app', PKG not in crash)
bad = [n for n, ok in results if not ok]
open(f'{OUT}/resultados.txt', 'w').write('\n'.join(('OK    ' if ok else 'FALLO ') + n for n, ok in results))
print(f'\n{len(results)-len(bad)}/{len(results)} comprobaciones correctas', flush=True)
sys.exit(1 if bad else 0)
