import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, Pressable, Switch, View } from 'react-native';
import { buildBackup, buildCsv, restoreBackup } from '../../src/data/backup';
import { saveSetting, wipeAll } from '../../src/data/repo';
import { LEAD_DAYS, NOTIF_HOURS } from '../../src/data/validate';
import { native } from '../../src/native';
import { AUTH_MESSAGES, authenticate } from '../../src/ui/biometrics';
import { CURRENCIES } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { pickText, shareText } from '../../src/ui/files';
import { Card, Icon, IconBadge, Label, Page, Press, Section, Select, Txt, useAccent } from '../../src/ui/kit';
import { configureSfx, play } from '../../src/ui/sfx';
import { Slider } from '../../src/ui/slider';
import { useStore } from '../../src/ui/store';
import { ACCENTS, C } from '../../src/ui/theme';

const NOTIF_TYPES = [
  ['notif_payment', 'calendar-alert', 'Pagos próximos', 'Pagos puntuales que se acercan'],
  ['notif_recurring', 'calendar-sync', 'Gastos programados', 'Suscripciones y otros gastos que se repiten'],
  ['notif_income', 'calendar-arrow-left', 'Ingresos previstos', 'Cobros programados'],
  ['notif_pending', 'calendar-question', 'Movimientos pendientes', 'Si llega la fecha y no lo has confirmado'],
  ['notif_budget_warn', 'gauge', 'Presupuesto casi agotado', 'Al llegar al 80 %'],
  ['notif_budget_over', 'gauge-full', 'Presupuesto superado', 'Al pasarte del límite'],
  ['notif_goals', 'piggy-bank-outline', 'Objetivos de ahorro', 'Fecha límite cercana u objetivo conseguido'],
] as const;

type BoolKey = 'hide_balances' | 'glow' | 'sound_enabled' | (typeof NOTIF_TYPES)[number][0];

function Row({ icon, title, detail, onPress, color, right }: {
  icon: string; title: string; detail?: string; onPress?: () => void; color?: string; right?: React.ReactNode;
}) {
  const accent = useAccent();
  const body = (
    <>
      <IconBadge icon={icon} color={color ?? accent} size={38} />
      <View style={{ flex: 1 }}>
        <Txt weight="medium" color={color}>{title}</Txt>
        {detail && <Txt size={12} color={C.dim}>{detail}</Txt>}
      </View>
      {right ?? <Icon name="chevron-right" color={C.faint} />}
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: 12 } as const;
  return onPress ? <Press onPress={onPress} style={style}>{body}</Press> : <View style={style}>{body}</View>;
}

export default function Settings() {
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const accent = useAccent();
  const s = data.settings;
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <Switch value={value} accessibilityLabel={label} onValueChange={onChange}
      trackColor={{ true: accent, false: C.surface2 }} thumbColor="#fff" />
  );
  const sw = (value: boolean, key: BoolKey, label: string) =>
    toggle(label, value, (v) => { mutate((db) => saveSetting(db, key, v)); });

  const [volume, setVolume] = useState(s.sound_volume);
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    const check = () => { native?.notificationsAllowed().then(setAllowed); };
    check();
    const sub = AppState.addEventListener('change', check);
    return () => sub.remove();
  }, []);

  const setNotifications = async (v: boolean) => {
    if (!(await mutate((db) => saveSetting(db, 'notif_enabled', v))) || !v) return;
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33)
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
    native?.sync();
    setAllowed((await native?.notificationsAllowed()) ?? true);
  };

  const setLock = async (v: boolean) => {
    // Tanto para activarlo (y no quedarte fuera) como para quitarlo hace falta tu biometría.
    const r = await authenticate(v ? 'Activar el bloqueo de Buck Me' : 'Desactivar el bloqueo de Buck Me');
    if (r !== 'ok') return dialog.alert('No se ha cambiado', AUTH_MESSAGES[r]);
    mutate((db) => saveSetting(db, 'biometric_lock', v));
  };

  const importBackup = () =>
    mutate(async (db) => {
      const json = await pickText();
      if (json == null) return;
      const ok = await dialog.confirm({
        title: 'Restaurar copia', confirmLabel: 'Sustituir mis datos', destructive: true,
        message: 'Todos los datos actuales de Buck Me se sustituirán por los de esta copia. Esta acción no se puede deshacer.',
      });
      if (!ok) return;
      await restoreBackup(db, json);
      dialog.alert('Copia restaurada', 'Tus datos se han importado correctamente.');
    });

  const wipe = async () => {
    if (!(await dialog.confirm({ title: 'Eliminar todos los datos', message: 'Se borrarán cuentas, movimientos, objetivos, programados, presupuestos, planes de gasto y ajustes. Te recomiendo exportar una copia antes.', confirmLabel: 'Continuar', destructive: true }))) return;
    if (!(await dialog.confirm({ title: '¿Seguro del todo?', message: 'No hay forma de deshacer esto.', confirmLabel: 'Borrar todo', destructive: true }))) return;
    if (await mutate(wipeAll)) router.dismissTo('/');
  };

  return (
    <Page title="Configuración">
      <Select label="Moneda" value={s.currency} onChange={(v) => { mutate((db) => saveSetting(db, 'currency', v)); }}
        options={Object.entries(CURRENCIES).map(([value, c]) => ({ value, label: `${c.label} (${c.symbol})` }))} />
      <Txt size={12} color={C.faint} style={{ marginTop: -8 }}>Cambia el símbolo; no convierte las cantidades.</Txt>

      <Section title="Preferencias visuales" />
      <Card style={{ gap: 18 }}>
        <View>
          <Label>Color de identidad</Label>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {ACCENTS.map((a) => (
              <Pressable key={a.color} accessibilityLabel={a.name} onPress={() => { mutate((db) => saveSetting(db, 'accent', a.color)); }}
                style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: a.color === s.accent ? '#fff' : 'transparent' }}>
                {a.color === s.accent && <Icon name="check" />}
              </Pressable>
            ))}
          </View>
        </View>
        <Row icon="blur" title="Efectos de brillo" detail="Resplandor en tarjetas y gráficos" right={sw(s.glow, 'glow', 'Efectos de brillo')} />
        <Row icon="eye-off-outline" title="Ocultar saldos" detail="Sustituye las cifras por puntos" right={sw(s.hide_balances, 'hide_balances', 'Ocultar saldos')} />
      </Card>

      <Section title="Sonidos" />
      <Card style={{ gap: 14 }}>
        <Row icon="volume-high" title="Efectos de sonido" detail="Sonidos breves al pulsar y al guardar"
          right={toggle('Efectos de sonido', s.sound_enabled, (v) => { mutate((db) => saveSetting(db, 'sound_enabled', v)).then(() => { if (v) play('confirm', true); }); })} />
        {s.sound_enabled && (
          <View>
            <Label>Volumen de los efectos: {volume} %</Label>
            <Slider label="Volumen de los efectos" value={volume}
              onChange={(v) => { setVolume(v); configureSfx(true, v); }}
              onCommit={(v) => { setVolume(v); configureSfx(true, v); play('tap'); mutate((db) => saveSetting(db, 'sound_volume', v)); }} />
          </View>
        )}
      </Card>

      <Section title="Seguridad" />
      <Card>
        <Row icon="fingerprint" title="Bloqueo biométrico" detail="Pide huella o rostro al abrir y al volver a la app"
          right={toggle('Bloqueo biométrico', s.biometric_lock, (v) => { setLock(v); })} />
      </Card>

      <Section title="Notificaciones" />
      <Card style={{ gap: 18 }}>
        <Row icon="bell-outline" title="Activar notificaciones" detail="Se generan en tu móvil, sin Internet y sin importes"
          right={toggle('Activar notificaciones', s.notif_enabled, (v) => { setNotifications(v); })} />
        {s.notif_enabled && !allowed && (
          <Row icon="bell-off-outline" title="Android las tiene bloqueadas" detail="Toca para permitirlas en los ajustes" color={C.amber}
            onPress={() => { native?.openSettings('notifications'); }} />
        )}
        {s.notif_enabled && NOTIF_TYPES.map(([key, icon, title, detail]) => (
          <Row key={key} icon={icon} title={title} detail={detail} right={sw(s[key], key, title)} />
        ))}
        {s.notif_enabled && (
          <>
            <Select label="Avisar con antelación" value={s.notif_lead_days} onChange={(v) => { mutate((db) => saveSetting(db, 'notif_lead_days', v)); }}
              options={LEAD_DAYS.map((d) => ({ value: d, label: d === 0 ? 'El mismo día' : d === 1 ? '1 día antes' : `${d} días antes` }))} />
            <Select label="Hora aproximada" value={s.notif_hour} onChange={(v) => { mutate((db) => saveSetting(db, 'notif_hour', v)); }}
              options={NOTIF_HOURS.map((h) => ({ value: h, label: `${h}:00` }))} />
            <Txt size={12} color={C.faint}>Android puede retrasar algunos avisos para ahorrar batería.</Txt>
          </>
        )}
      </Card>

      <Section title="Widgets" />
      <Card style={{ gap: 12 }}>
        <Row icon="widgets-outline" title="Un widget por cuenta" detail="Cada widget enseña la cuenta que elijas al añadirlo, nunca el total" />
        <Txt size={12} color={C.faint}>Para añadir uno, mantén pulsado un hueco de la pantalla de inicio, toca Widgets y busca Buck Me. Para cambiar la cuenta de uno que ya tienes, mantenlo pulsado y elige Configurar. Si activas «Ocultar saldos», los widgets también ocultan el importe.</Txt>
      </Card>

      <Section title="Organización" />
      <Card>
        <Row icon="shape-outline" title="Gestionar categorías" onPress={() => router.push('/settings/categories')} />
      </Card>

      <Section title="Tus datos" />
      <Card style={{ gap: 18 }}>
        <Row icon="database-export-outline" title="Exportar copia de seguridad" detail="Todo Buck Me en un archivo JSON"
          onPress={() => { mutate(async (db) => shareText(`buckme-backup-${today}.json`, await buildBackup(db), 'application/json')); }} />
        <Row icon="database-import-outline" title="Importar copia de seguridad" detail="Restaura un JSON exportado antes" onPress={() => { importBackup(); }} />
        <Row icon="file-delimited-outline" title="Exportar movimientos a CSV" detail="Para Excel o Google Sheets"
          onPress={() => { mutate(() => shareText(`buckme-movimientos-${today}.csv`, buildCsv(data), 'text/csv')); }} />
      </Card>

      <Section title="Zona de peligro" />
      <Card style={{ borderColor: C.red + '44' }}>
        <Row icon="trash-can-outline" title="Eliminar todos los datos" color={C.red} onPress={wipe} />
      </Card>
      <Txt size={12} color={C.faint} center>Buck Me 1.4.0 · Tus datos solo se guardan en este dispositivo</Txt>
    </Page>
  );
}
