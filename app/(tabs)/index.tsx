import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { saveSetting } from '../../src/data/repo';
import { addDays, formatDay, formatMonth } from '../../src/domain/dates';
import * as F from '../../src/domain/finance';
import { BalanceCard } from '../../src/ui/balanceCard';
import { AreaChart } from '../../src/ui/charts';
import { Card, Empty, Icon, IconBadge, IconButton, Press, Progress, Section, TabScreen, Txt, useAccent } from '../../src/ui/kit';
import { Money, TxRow } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

function UpcomingList({ items, empty }: { items: F.Upcoming[]; empty: string }) {
  if (items.length === 0) return <Card><Txt size={13} color={C.dim}>{empty}</Txt></Card>;
  return (
    <Card style={{ paddingVertical: 6 }}>
      {items.slice(0, 3).map(({ schedule: s, date, overdue }) => (
        <Press key={s.id} onPress={() => router.push(`/planning/confirm?id=${s.id}`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
          <IconBadge icon={s.type === 'income' ? 'calendar-arrow-left' : 'calendar-clock'} color={s.type === 'income' ? C.green : C.red} size={38} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt weight="medium" lines={1}>{s.concept}</Txt>
            <Txt size={12} color={overdue ? C.amber : C.dim}>{overdue ? 'Vencido · ' : ''}{formatDay(date)}</Txt>
          </View>
          <Money cents={s.type === 'income' ? s.amount_cents : -s.amount_cents} color={s.type === 'income' ? C.green : C.red} size={15} signed />
        </Press>
      ))}
    </Card>
  );
}

export default function Home() {
  const { data, today, mutate } = useStore();
  const accent = useAccent();
  const t = F.totals(data);
  const month = F.flows(data.transactions, today.slice(0, 7) + '-01', today);
  const recent = F.sortedTransactions(data.transactions).slice(0, 5);
  const up = F.upcoming(data, today);
  const series = F.balanceSeries(data, F.sampleDates(addDays(today, -29), today, 30));
  const hidden = data.settings.hide_balances;

  return (
    <TabScreen title="Buck Me" logo subtitle={formatMonth(today)}
      right={<>
        <IconButton icon={hidden ? 'eye-off-outline' : 'eye-outline'} label={hidden ? 'Mostrar saldos' : 'Ocultar saldos'} onPress={() => mutate((db) => saveSetting(db, 'hide_balances', !hidden))} />
        <IconButton icon="cog-outline" label="Configuración" onPress={() => router.push('/settings')} />
      </>}>
      <BalanceCard total={t.total} available={t.available} reserved={t.reserved} glow={data.settings.glow} />
      {t.available < 0 && (
        <Txt size={12} color={C.amber}>Has reservado más dinero del que tienes. Retira parte de algún objetivo.</Txt>
      )}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="arrow-bottom-left" size={17} color={C.green} />
            <Txt size={12} color={C.dim}>Ingresos del mes</Txt>
          </View>
          <Money cents={month.income} size={19} color={C.green} fit />
        </Card>
        <Card style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="arrow-top-right" size={17} color={C.red} />
            <Txt size={12} color={C.dim}>Gastos del mes</Txt>
          </View>
          <Money cents={month.expense} size={19} color={C.red} fit />
        </Card>
      </View>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt color={C.dim}>Balance mensual</Txt>
        <Money cents={month.balance} signed size={19} color={month.balance < 0 ? C.red : month.balance > 0 ? C.green : C.text} />
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          { label: 'Planning', icon: 'calendar-sync', to: '/planning' as const },
          { label: 'Budgets', icon: 'gauge', to: '/budgets' as const },
        ].map((x) => (
          <View key={x.label} style={{ flex: 1 }}>
            <Card onPress={() => router.push(x.to)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
              <IconBadge icon={x.icon} color={accent} size={38} />
              <Txt weight="semi" style={{ flex: 1 }} lines={1}>{x.label}</Txt>
            </Card>
          </View>
        ))}
      </View>

      {data.accounts.length === 0 ? (
        <Empty icon="wallet-plus-outline" title="Empieza con una cuenta" text="Añade tu banco, tu efectivo o tu hucha con el saldo que tienen hoy. El resto lo calcula Buck Me." action="Crear cuenta" onAction={() => router.push('/account/form')} />
      ) : (
        <>
          <Section title="Evolución del saldo" action="Ver analytics" onAction={() => router.navigate('/analytics')} />
          <Card>
            <AreaChart glow={data.settings.glow} points={series.map((p) => ({ date: p.date, value: p.available }))} />
          </Card>

          <Section title="Últimos movimientos" action="Ver todos" onAction={() => router.navigate('/activity')} />
          {recent.length ? (
            <Card style={{ paddingVertical: 6 }}>{recent.map((x) => <TxRow key={x.id} tx={x} />)}</Card>
          ) : (
            <Empty icon="receipt" title="Aún no hay movimientos" text="Registra tu primer ingreso o gasto con el botón +." />
          )}

          <Section title="Próximos ingresos" action="Planning" onAction={() => router.push('/planning')} />
          <UpcomingList items={up.filter((u) => u.schedule.type === 'income')} empty="No tienes ingresos programados." />
          <Section title="Próximos gastos" action="Planning" onAction={() => router.push('/planning')} />
          <UpcomingList items={up.filter((u) => u.schedule.type === 'expense')} empty="No tienes gastos programados." />

          <Section title="Objetivos de ahorro" action="Ver todos" onAction={() => router.navigate('/savings')} />
          {data.goals.length ? (
            <Card style={{ gap: 16 }}>
              {data.goals.slice(0, 3).map((g) => {
                const p = F.goalProgress(data, g.id);
                return (
                  <Press key={g.id} onPress={() => router.push(`/goal/${g.id}`)} style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <IconBadge icon={g.icon} color={g.color} size={34} />
                      <Txt weight="medium" style={{ flex: 1 }} lines={1}>{g.name}</Txt>
                      <Txt size={13} color={C.dim}>{p.percent} %</Txt>
                    </View>
                    <Progress ratio={p.saved / p.target} color={g.color} height={6} />
                  </Press>
                );
              })}
            </Card>
          ) : (
            <Card><Txt size={13} color={C.dim}>Todavía no has creado ningún objetivo.</Txt></Card>
          )}
        </>
      )}
    </TabScreen>
  );
}
