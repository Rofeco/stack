import { router } from 'expo-router';
import React from 'react';
import { Pressable, Switch, View } from 'react-native';
import { buildBackup, buildCsv, restoreBackup } from '../../src/data/backup';
import { saveSetting, wipeAll } from '../../src/data/repo';
import { CURRENCIES } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { pickText, shareText } from '../../src/ui/files';
import { Card, Icon, IconBadge, Label, Page, Press, Section, Select, Txt, useAccent } from '../../src/ui/kit';
import { useStore } from '../../src/ui/store';
import { ACCENTS, C } from '../../src/ui/theme';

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
  const sw = (value: boolean, key: 'hide_balances' | 'glow') => (
    <Switch value={value} onValueChange={(v) => { mutate((db) => saveSetting(db, key, v)); }}
      trackColor={{ true: accent, false: C.surface2 }} thumbColor="#fff" />
  );

  const importBackup = () =>
    mutate(async (db) => {
      const json = await pickText();
      if (json == null) return;
      const ok = await dialog.confirm({
        title: 'Restaurar copia', confirmLabel: 'Sustituir mis datos', destructive: true,
        message: 'Todos los datos actuales de STACK se sustituirán por los de esta copia. Esta acción no se puede deshacer.',
      });
      if (!ok) return;
      await restoreBackup(db, json);
      dialog.alert('Copia restaurada', 'Tus datos se han importado correctamente.');
    });

  const wipe = async () => {
    if (!(await dialog.confirm({ title: 'Eliminar todos los datos', message: 'Se borrarán cuentas, movimientos, objetivos, programados, presupuestos y ajustes. Te recomiendo exportar una copia antes.', confirmLabel: 'Continuar', destructive: true }))) return;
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
        <Row icon="blur" title="Efectos de brillo" detail="Resplandor en tarjetas y gráficos" right={sw(s.glow, 'glow')} />
        <Row icon="eye-off-outline" title="Ocultar saldos" detail="Sustituye las cifras por puntos" right={sw(s.hide_balances, 'hide_balances')} />
      </Card>

      <Section title="Organización" />
      <Card>
        <Row icon="shape-outline" title="Gestionar categorías" onPress={() => router.push('/settings/categories')} />
      </Card>

      <Section title="Tus datos" />
      <Card style={{ gap: 18 }}>
        <Row icon="database-export-outline" title="Exportar copia de seguridad" detail="Todo STACK en un archivo JSON"
          onPress={() => { mutate(async (db) => shareText(`stack-backup-${today}.json`, await buildBackup(db), 'application/json')); }} />
        <Row icon="database-import-outline" title="Importar copia de seguridad" detail="Restaura un JSON exportado antes" onPress={() => { importBackup(); }} />
        <Row icon="file-delimited-outline" title="Exportar movimientos a CSV" detail="Para Excel o Google Sheets"
          onPress={() => { mutate(() => shareText(`stack-movimientos-${today}.csv`, buildCsv(data), 'text/csv')); }} />
      </Card>

      <Section title="Zona de peligro" />
      <Card style={{ borderColor: C.red + '44' }}>
        <Row icon="trash-can-outline" title="Eliminar todos los datos" color={C.red} onPress={wipe} />
      </Card>
      <Txt size={12} color={C.faint} center>STACK 1.0.0 · Tus datos solo se guardan en este dispositivo</Txt>
    </Page>
  );
}
