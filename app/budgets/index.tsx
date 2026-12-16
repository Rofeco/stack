import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { formatMonth } from '../../src/domain/dates';
import { budgetStatus } from '../../src/domain/finance';
import { Card, Empty, IconBadge, IconButton, Page, Progress, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

const STATE = {
  ok: { label: 'Dentro del límite', color: C.green },
  warn: { label: 'A punto de agotarse', color: C.amber },
  over: { label: 'Superado', color: C.red },
};

export default function Budgets() {
  const { data, today } = useStore();
  const items = budgetStatus(data, today.slice(0, 7));
  return (
    <Page title="Budgets" right={<IconButton icon="plus" label="Crear presupuesto" onPress={() => router.push('/budgets/form')} />}>
      {items.length === 0 ? (
        <Empty icon="gauge" title="Sin presupuestos" text="Pon un límite mensual a Alimentación, Ocio o la categoría que quieras y Buck Me te avisará cuando te acerques." action="Crear presupuesto" onAction={() => router.push('/budgets/form')} />
      ) : (
        <Txt size={13} color={C.dim}>Consumo de {formatMonth(today)}. Se reinicia cada mes.</Txt>
      )}
      {items.map((b) => {
        const cat = data.categories.find((c) => c.id === b.category_id)!;
        const st = STATE[b.state];
        return (
          <Card key={b.id} onPress={() => router.push(`/budgets/form?id=${b.id}`)} style={{ gap: 13, borderColor: b.state === 'ok' ? C.border : st.color + '66' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBadge icon={cat.icon} color={cat.color} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semi" lines={1}>{cat.name}</Txt>
                <Txt size={12} color={st.color}>{st.label}</Txt>
              </View>
              <Txt size={22} weight="bold" color={st.color}>{b.percent}%</Txt>
            </View>
            <Progress ratio={b.spent / b.limit_cents} color={st.color} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {([['Gastado', b.spent], [b.remaining < 0 ? 'Excedido' : 'Restante', Math.abs(b.remaining)], ['Límite', b.limit_cents]] as const).map(([k, v]) => (
                <View key={k} style={{ gap: 2 }}>
                  <Txt size={11} color={C.faint}>{k}</Txt>
                  <Money cents={v} size={13} color={k === 'Excedido' ? C.red : C.text} />
                </View>
              ))}
            </View>
          </Card>
        );
      })}
    </Page>
  );
}
