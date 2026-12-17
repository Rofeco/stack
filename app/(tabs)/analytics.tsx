import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { addDays, addMonths, diffDays, formatMonth, formatShort, monthOf, shortMonth, startOfMonth } from '../../src/domain/dates';
import * as F from '../../src/domain/finance';
import { AreaChart, Donut, FlowBars } from '../../src/ui/charts';
import { Card, Empty, IconBadge, Progress, Section, TabScreen, Txt, useAccent } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { DateField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { ownsHorizontalDrag } from '../../src/ui/swipe';
import { C } from '../../src/ui/theme';

const PERIODS: { value: F.Period; label: string }[] = [
  { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }, { value: '3m', label: '3 meses' },
  { value: '6m', label: '6 meses' }, { value: 'year', label: 'Año' }, { value: 'custom', label: 'Personalizado' },
];

/** Divide el periodo en tramos legibles para el gráfico de barras. */
function buckets(from: string, to: string) {
  const days = diffDays(from, to) + 1;
  const out: { label: string; from: string; to: string }[] = [];
  if (days <= 62) {
    const step = Math.ceil(days / 7);
    for (let d = from; d <= to; d = addDays(d, step)) {
      const end = addDays(d, step - 1);
      out.push({ label: String(Number(d.slice(8))), from: d, to: end < to ? end : to });
    }
  } else {
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
    const step = Math.ceil(months / 12);
    for (let m = startOfMonth(from); m <= to; m = addMonths(m, step)) {
      const end = addDays(addMonths(m, step), -1);
      out.push({ label: months > 12 ? `${shortMonth(m)} ${m.slice(2, 4)}` : shortMonth(m), from: m < from ? from : m, to: end < to ? end : to });
    }
  }
  return out;
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card style={{ flex: 1, gap: 6 }}>
      <Txt size={12} color={C.dim}>{label}</Txt>
      {children}
    </Card>
  );
}

export default function Analytics() {
  const { data, today } = useStore();
  const accent = useAccent();
  const [period, setPeriod] = useState<F.Period>('month');
  const [customFrom, setCustomFrom] = useState(addDays(today, -29));
  const [customTo, setCustomTo] = useState(today);

  const { from, to } = period === 'custom' ? { from: customFrom, to: customTo } : F.periodRange(period, today);
  const st = F.periodStats(data, from, to, today);
  const cats = F.expensesByCategory(data, from, to);
  const series = F.balanceSeries(data, F.sampleDates(from, to));
  const months = F.monthlyComparison(data.transactions, to);
  const bars = buckets(from, to).map((b) => ({ label: b.label, ...F.flows(data.transactions, b.from, b.to) }));

  return (
    <TabScreen title="Analytics" subtitle={`${formatShort(from)} — ${formatShort(to)}`}>
      <ScrollView horizontal {...ownsHorizontalDrag} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}>
        {PERIODS.map((p) => (
          <Pressable key={p.value} onPress={() => setPeriod(p.value)} accessibilityRole="button" accessibilityState={{ selected: p.value === period }}
            style={{ paddingHorizontal: 15, paddingVertical: 9, borderRadius: 14, backgroundColor: p.value === period ? accent : C.surface, borderWidth: 1, borderColor: p.value === period ? accent : C.border }}>
            <Txt size={13} weight="semi" color={p.value === period ? '#fff' : C.dim}>{p.label}</Txt>
          </Pressable>
        ))}
      </ScrollView>
      {period === 'custom' && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><DateField label="Desde" value={customFrom} onChange={setCustomFrom} max={customTo} /></View>
          <View style={{ flex: 1 }}><DateField label="Hasta" value={customTo} onChange={setCustomTo} min={customFrom} max={today} /></View>
        </View>
      )}

      {data.accounts.length === 0 && data.transactions.length === 0 ? (
        <Empty icon="chart-box-outline" title="Sin datos todavía" text="En cuanto crees una cuenta y registres movimientos, aquí aparecerán tus estadísticas." />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label="Ingresos"><Money cents={st.income} size={19} color={C.green} fit /></Stat>
            <Stat label="Gastos"><Money cents={st.expense} size={19} color={C.red} fit /></Stat>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label="Porcentaje de ahorro">
              <Txt size={19} weight="semi" color={st.savingsRate == null ? C.dim : st.savingsRate < 0 ? C.red : C.green}>
                {st.savingsRate == null ? 'Sin ingresos' : `${st.savingsRate} %`}
              </Txt>
            </Stat>
            <Stat label="Media de gasto diario"><Money cents={st.dailyExpense} size={19} fit /></Stat>
          </View>

          <Section title="Ingresos frente a gastos" />
          <Card style={{ gap: 14 }}>
            <FlowBars items={bars} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt size={12} color={C.dim}>Balance del periodo</Txt>
              <Money cents={st.balance} signed size={15} color={st.balance < 0 ? C.red : C.green} />
            </View>
          </Card>

          <Section title="Gastos por categoría" />
          {cats.length ? (
            <Card style={{ gap: 16 }}>
              <Donut slices={cats.map((c) => ({ value: c.cents, color: c.category.color }))} centerLabel="Gastado" centerCents={st.expense} />
              {cats.map((c) => (
                <View key={c.category.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <IconBadge icon={c.category.icon} color={c.category.color} size={34} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Txt size={13} weight="medium" lines={1} style={{ flexShrink: 1 }}>{c.category.name} · {c.percent} %</Txt>
                      <Money cents={c.cents} size={13} />
                    </View>
                    <Progress ratio={c.cents / st.expense} color={c.category.color} height={5} />
                  </View>
                </View>
              ))}
            </Card>
          ) : (
            <Card><Txt size={13} color={C.dim}>No hay gastos en este periodo.</Txt></Card>
          )}

          <Section title="Evolución del saldo" />
          <Card style={{ gap: 8 }}>
            <Txt size={12} color={C.dim}>Dinero disponible, sin contar lo reservado</Txt>
            <AreaChart glow={data.settings.glow} points={series.map((p) => ({ date: p.date, value: p.available }))} />
          </Card>

          <Section title="Evolución del patrimonio total" />
          <Card style={{ gap: 8 }}>
            <Txt size={12} color={C.dim}>Suma de todas tus cuentas</Txt>
            <AreaChart glow={data.settings.glow} color="#22D3EE" points={series.map((p) => ({ date: p.date, value: p.net }))} />
          </Card>

          <Section title="Comparativa mensual" />
          <Card style={{ gap: 14 }}>
            {[...months].reverse().map((m) => (
              <View key={m.month} style={{ gap: 5 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt size={13} weight="medium" color={m.month === monthOf(to) ? C.text : C.dim}>{formatMonth(m.month)}</Txt>
                  <Money cents={m.balance} signed size={13} color={m.balance < 0 ? C.red : m.balance > 0 ? C.green : C.dim} />
                </View>
                <View style={{ flexDirection: 'row', gap: 14 }}>
                  <Money cents={m.income} size={11} weight="regular" color={C.green} signed />
                  <Money cents={-m.expense} size={11} weight="regular" color={C.red} signed />
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </TabScreen>
  );
}
