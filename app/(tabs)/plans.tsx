import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { formatDate } from '../../src/domain/dates';
import { planStatus, planSummary, sortPlans, type PlanSort } from '../../src/domain/plans';
import type { PlanStatus } from '../../src/domain/types';
import { Button, Card, Empty, IconBadge, IconButton, Progress, Select, TabScreen, Txt, useAccent } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { kindOf, STATUS } from '../../src/ui/plans';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

const FILTERS: { value: PlanStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Todos' }, { value: 'upcoming', label: 'Próximos' }, { value: 'active', label: 'En curso' },
  { value: 'done', label: 'Finalizados' }, { value: 'archived', label: 'Archivados' },
];

export default function Plans() {
  const { data, today } = useStore();
  const accent = useAccent();
  const [filter, setFilter] = useState<PlanStatus | 'all'>('all');
  const [sort, setSort] = useState<PlanSort>('date');
  const list = sortPlans(data.plans.filter((p) => filter === 'all' || planStatus(p, today) === filter), sort);
  const create = () => router.push('/plan/form');

  return (
    <TabScreen title="Planes de gasto" subtitle="Prepara cada ocasión"
      right={<IconButton icon="plus" label="Crear plan de gasto" onPress={create} />}>
      {data.plans.length === 0 ? (
        <Empty icon="clipboard-text-outline" title="Calcula antes de gastar" text="Un viaje, Navidad, un cumpleaños… Apunta lo que crees que vas a gastar y compáralo después con lo real. Un plan no descuenta dinero de tus cuentas." action="Crear plan de gasto" onAction={create} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FILTERS.map((f) => (
              <Pressable key={f.value} onPress={() => setFilter(f.value)} accessibilityRole="button" accessibilityState={{ selected: f.value === filter }}
                style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 14, backgroundColor: f.value === filter ? accent : C.surface, borderWidth: 1, borderColor: f.value === filter ? accent : C.border }}>
                <Txt size={13} weight="semi" color={f.value === filter ? '#fff' : C.dim}>{f.label}</Txt>
              </Pressable>
            ))}
          </View>
          <Select label="Ordenar por" value={sort} onChange={setSort} options={[
            { value: 'date', label: 'Fecha de inicio' }, { value: 'budget', label: 'Presupuesto' }, { value: 'name', label: 'Nombre' },
          ]} />
          {list.length === 0 && <Card><Txt size={13} color={C.dim}>No hay planes en este filtro.</Txt></Card>}
          {list.map((p) => {
            const k = kindOf(p.kind);
            const st = STATUS[planStatus(p, today)];
            const s = planSummary(p, data.plan_items);
            const base = p.budget_cents ?? s.estimated;
            const over = p.budget_cents !== null && s.spent > p.budget_cents;
            return (
              <Card key={p.id} onPress={() => router.push(`/plan/${p.id}`)} style={{ gap: 13 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <IconBadge icon={k.icon} color={k.color} size={46} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight="semi" lines={1}>{p.name}</Txt>
                    <Txt size={12} color={C.dim}>{p.start_date === p.end_date ? formatDate(p.start_date) : `${formatDate(p.start_date)} — ${formatDate(p.end_date)}`}</Txt>
                  </View>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 11, backgroundColor: st.color + '22' }}>
                    <Txt size={11} weight="semi" color={st.color}>{st.label}</Txt>
                  </View>
                </View>
                <Progress ratio={base > 0 ? s.spent / base : 0} color={over ? C.red : k.color} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {([['Estimado', s.estimated], ['Gastado', s.spent], ['Tope', p.budget_cents]] as const).map(([label, v]) => (
                    <View key={label} style={{ flex: 1, gap: 2 }}>
                      <Txt size={11} color={C.dim}>{label}</Txt>
                      {v === null ? <Txt size={14} color={C.faint}>Sin límite</Txt> : <Money cents={v} size={14} fit color={label === 'Gastado' && over ? C.red : C.text} />}
                    </View>
                  ))}
                </View>
                <Txt size={12} color={s.estimateOverBudget > 0 ? C.amber : C.faint}>
                  {s.items.length === 0 ? 'Sin gastos apuntados' : `${s.items.length} ${s.items.length === 1 ? 'gasto' : 'gastos'}`}{s.estimateOverBudget > 0 ? ' · ⚠ Lo estimado supera tu tope' : ''}
                </Txt>
              </Card>
            );
          })}
          <Button label="Crear plan de gasto" icon="plus" variant="ghost" onPress={create} />
        </>
      )}
    </TabScreen>
  );
}
