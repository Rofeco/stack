import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { formatDate } from '../../src/domain/dates';
import * as F from '../../src/domain/finance';
import { Card, Empty, IconBadge, IconButton, Progress, TabScreen, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function Savings() {
  const { data } = useStore();
  const t = F.totals(data);
  return (
    <TabScreen title="Savings" subtitle="Objetivos de ahorro"
      right={<IconButton icon="plus" label="Crear objetivo" onPress={() => router.push('/goal/form')} />}>
      {data.goals.length === 0 ? (
        <Empty icon="piggy-bank-outline" title="Ponle nombre a tu próxima meta" text="Un objetivo reserva parte del dinero que ya tienes en tus cuentas. No suma dinero nuevo a tu patrimonio." action="Crear objetivo" onAction={() => router.push('/goal/form')} />
      ) : (
        <>
          <Card style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={11} color={C.dim}>Reservado</Txt>
              <Money cents={t.reserved} size={22} weight="bold" fit />
            </View>
            <View style={{ width: 1, backgroundColor: C.border }} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={11} color={C.dim}>Disponible</Txt>
              <Money cents={t.available} size={22} weight="bold" color={t.available < 0 ? C.red : C.text} fit />
            </View>
          </Card>
          {data.goals.map((g) => {
            const p = F.goalProgress(data, g.id);
            return (
              <Card key={g.id} onPress={() => router.push(`/goal/${g.id}`)} style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <IconBadge icon={g.icon} color={g.color} size={46} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight="semi" lines={1}>{g.name}</Txt>
                    <Txt size={12} color={C.dim}>{g.deadline ? `Hasta el ${formatDate(g.deadline)}` : 'Sin fecha límite'}</Txt>
                  </View>
                  <Txt size={24} weight="bold" color={g.color}>{p.percent}%</Txt>
                </View>
                <Progress ratio={p.saved / p.target} color={g.color} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Money cents={p.saved} size={14} />
                  <View style={{ flexDirection: 'row', gap: 5 }}>
                    <Txt size={14} color={C.faint}>de</Txt>
                    <Money cents={p.target} size={14} weight="regular" color={C.dim} />
                  </View>
                </View>
              </Card>
            );
          })}
        </>
      )}
    </TabScreen>
  );
}
