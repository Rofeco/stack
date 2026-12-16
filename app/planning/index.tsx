import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { deleteScheduled } from '../../src/data/repo';
import { formatDate, formatDay } from '../../src/domain/dates';
import { upcoming } from '../../src/domain/finance';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, Empty, IconBadge, IconButton, Page, Section, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { FREQUENCIES } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function Planning() {
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const items = upcoming(data, today);
  const inactive = data.scheduled.filter((s) => !s.active);

  return (
    <Page title="Planning" right={<IconButton icon="plus" label="Programar movimiento" onPress={() => router.push('/planning/form')} />}>
      {items.length === 0 && (
        <Empty icon="calendar-sync" title="Nada programado" text="Añade tu nómina, el alquiler o tus suscripciones. No tocarán tu saldo hasta que los confirmes." action="Programar movimiento" onAction={() => router.push('/planning/form')} />
      )}
      {items.length > 0 && <Section title="Próximos vencimientos" />}
      {items.map(({ schedule: s, date, overdue }) => {
        const cat = data.categories.find((c) => c.id === s.category_id);
        const income = s.type === 'income';
        return (
          <Card key={s.id} style={{ gap: 14, borderColor: overdue ? C.amber + '66' : C.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBadge icon={cat?.icon ?? 'calendar'} color={cat?.color ?? '#9CA3AF'} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semi" lines={1}>{s.concept}</Txt>
                <Txt size={12} color={overdue ? C.amber : C.dim}>
                  {overdue ? `Vencido · ${formatDate(date)}` : formatDay(date, today)} · {FREQUENCIES.find((f) => f.value === s.frequency)?.label}
                </Txt>
              </View>
              <Money cents={income ? s.amount_cents : -s.amount_cents} signed color={income ? C.green : C.red} size={15} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label={income ? 'Marcar cobrado' : 'Marcar pagado'} onPress={() => router.push(`/planning/confirm?id=${s.id}`)} /></View>
              <IconButton icon="pencil-outline" label="Editar programación" onPress={() => router.push(`/planning/form?id=${s.id}`)} />
            </View>
          </Card>
        );
      })}
      {inactive.length > 0 && <Section title="Cancelados y finalizados" />}
      {inactive.map((s) => (
        <Card key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: 0.75 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt weight="medium" lines={1}>{s.concept}</Txt>
            <Txt size={12} color={C.dim}>{FREQUENCIES.find((f) => f.value === s.frequency)?.label}</Txt>
          </View>
          <Money cents={s.type === 'income' ? s.amount_cents : -s.amount_cents} signed size={14} color={C.dim} />
          <IconButton icon="trash-can-outline" label="Eliminar programación" color={C.red}
            onPress={async () => {
              if (await dialog.confirm({ title: 'Eliminar programación', message: `Se eliminará «${s.concept}» de Planning. Los movimientos que ya confirmaste se conservan.`, confirmLabel: 'Eliminar', destructive: true }))
                mutate((db) => deleteScheduled(db, s.id));
            }} />
        </Card>
      ))}
    </Page>
  );
}
