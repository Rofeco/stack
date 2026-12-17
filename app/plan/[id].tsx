import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { deletePlan, movePlanItem, setPlanStatus } from '../../src/data/repo';
import { formatDate, formatShort } from '../../src/domain/dates';
import { planStatus, planSummary } from '../../src/domain/plans';
import type { Plan, PlanItem } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, Empty, goBack, Icon, IconBadge, IconButton, Missing, Page, Progress, Section, Segmented, Select, Txt, useAccent } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { kindOf, STATUS } from '../../src/ui/plans';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

function Figure({ label, cents, color }: { label: string; cents: number; color?: string }) {
  return (
    <View style={{ width: '50%', paddingVertical: 8, paddingRight: 8, gap: 3 }}>
      <Txt size={11} color={C.dim}>{label}</Txt>
      <Money cents={cents} size={19} fit color={color} />
    </View>
  );
}

export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const accent = useAccent();
  const [show, setShow] = useState<'all' | 'pending' | 'done'>('all');
  const [grouped, setGrouped] = useState(false);
  const [sorting, setSorting] = useState(false);
  const p = data.plans.find((x) => x.id === Number(id));
  if (!p) return <Missing what="Este plan" />;

  const s = planSummary(p, data.plan_items);
  const k = kindOf(p.kind);
  const st = STATUS[planStatus(p, today)];
  const visible = s.items.filter((i) => show === 'all' || (show === 'done') === !!i.done);
  const cat = (i: PlanItem) => data.categories.find((c) => c.id === i.category_id);
  const groups = grouped
    ? [...new Set(visible.map((i) => i.category_id))].map((c) => ({ key: c, items: visible.filter((i) => i.category_id === c) }))
    : [{ key: 0, items: visible }];
  const add = () => router.push(`/plan/item?plan=${p.id}`);

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar plan', confirmLabel: 'Eliminar', destructive: true,
      message: `Se eliminará «${p.name}» con toda su tabla de gastos. Los movimientos reales que hayas registrado se conservan.`,
    });
    if (ok && (await mutate((db) => deletePlan(db, p.id)))) goBack();
  };

  const row = (i: PlanItem, n: number) => {
    const c = cat(i);
    return (
      <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: n ? 1 : 0, borderTopColor: C.border }}>
        {sorting ? (
          <View style={{ gap: 6 }}>
            {([[-1, 'chevron-up', 'Subir'], [1, 'chevron-down', 'Bajar']] as const).map(([step, icon, verb]) => (
              <Pressable key={step} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${verb} ${i.concept}`} onPress={() => { mutate((db) => movePlanItem(db, i.id, step)); }}
                style={{ width: 38, height: 30, borderRadius: 10, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={icon} size={22} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={`${i.done ? 'Realizado' : 'Marcar como realizado'}: ${i.concept}`}
            onPress={() => router.push(`/plan/complete?id=${i.id}`)}
            style={{ width: 38, height: 38, borderRadius: 13, borderWidth: 1.5, borderColor: i.done ? C.green : C.border, backgroundColor: i.done ? C.green + '22' : C.surface2, alignItems: 'center', justifyContent: 'center' }}>
            {!!i.done && <Icon name="check" size={22} color={C.green} />}
          </Pressable>
        )}
        <Pressable style={{ flex: 1, minWidth: 0, gap: 3 }} accessibilityRole="button" accessibilityLabel={`Editar ${i.concept}`}
          onPress={() => router.push(`/plan/item?plan=${p.id}&id=${i.id}`)}>
          <Txt weight="medium" lines={2}>{i.concept}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {c && <Icon name={c.icon} size={13} color={c.color} />}
            <Txt size={11} color={C.dim} lines={1} style={{ flexShrink: 1 }}>{c?.name}{i.date ? ` · ${formatShort(i.date)}` : ''}{i.transaction_id !== null ? ' · registrado' : ''}</Txt>
          </View>
          {!!i.notes && <Txt size={11} color={C.faint} lines={2}>{i.notes}</Txt>}
        </Pressable>
        <View style={{ width: 82, alignItems: 'flex-end' }}>
          <Money cents={i.estimated_cents} size={14} fit color={i.done ? C.dim : C.text} />
        </View>
        <View style={{ width: 82, alignItems: 'flex-end' }}>
          {i.done ? <Money cents={i.real_cents ?? 0} size={14} fit color={(i.real_cents ?? 0) > i.estimated_cents ? C.red : C.green} /> : <Txt size={14} color={C.faint}>—</Txt>}
        </View>
      </View>
    );
  };

  return (
    <Page title={p.name} right={<IconButton icon="pencil-outline" label="Editar plan" onPress={() => router.push(`/plan/form?id=${p.id}`)} />}>
      <Card style={{ gap: 14, borderColor: k.color + '66' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBadge icon={k.icon} color={k.color} size={50} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt weight="semi">{k.label} · <Txt weight="semi" color={st.color}>{st.label}</Txt></Txt>
            <Txt size={12} color={C.dim}>{p.start_date === p.end_date ? formatDate(p.start_date) : `${formatDate(p.start_date)} — ${formatDate(p.end_date)}`}</Txt>
          </View>
        </View>
        {!!p.description && <Txt size={14} color={C.dim} style={{ lineHeight: 20 }}>{p.description}</Txt>}
        {p.budget_cents !== null && (
          <View style={{ gap: 8 }}>
            <Progress ratio={s.spent / p.budget_cents} color={s.spent > p.budget_cents ? C.red : k.color} height={12} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt size={13} weight="semi" color={s.spent > p.budget_cents ? C.red : k.color}>{s.percent} % del presupuesto consumido</Txt>
              <Money cents={p.budget_cents} size={13} color={C.dim} />
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Figure label="Total estimado" cents={s.estimated} />
          <Figure label="Total gastado" cents={s.spent} />
          <Figure label="Diferencia (previsto − gastado)" cents={s.difference} color={s.difference < 0 ? C.red : undefined} />
          {s.remaining !== null ? <Figure label="Restante del máximo" cents={s.remaining} color={s.remaining < 0 ? C.red : C.green} /> : (
            <View style={{ width: '50%', paddingVertical: 8, gap: 3 }}>
              <Txt size={11} color={C.dim}>Presupuesto máximo</Txt>
              <Txt size={15} color={C.faint}>Sin límite</Txt>
            </View>
          )}
        </View>
        <Txt size={13} color={C.dim}>{s.pending} {s.pending === 1 ? 'pendiente' : 'pendientes'} · {s.done} {s.done === 1 ? 'realizado' : 'realizados'}</Txt>
        {s.done > 0 && s.savedVsEstimate !== 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
            <Txt size={13} color={s.savedVsEstimate > 0 ? C.green : C.red}>{s.savedVsEstimate > 0 ? 'Has ahorrado' : 'Te has pasado'}</Txt>
            <Money cents={Math.abs(s.savedVsEstimate)} size={13} color={s.savedVsEstimate > 0 ? C.green : C.red} />
            <Txt size={13} color={s.savedVsEstimate > 0 ? C.green : C.red}>respecto a lo estimado para esos gastos</Txt>
          </View>
        )}
      </Card>

      {s.estimateOverBudget > 0 && (
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: C.amber + '66', backgroundColor: C.amber + '12' }}>
          <Icon name="alert-outline" size={26} color={C.amber} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt weight="semi" color={C.amber}>Lo estimado supera tu máximo</Txt>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              <Txt size={12} color={C.dim}>Te pasas en</Txt>
              <Money cents={s.estimateOverBudget} size={12} color={C.amber} />
            </View>
          </View>
        </Card>
      )}

      <Section title="Gastos previstos" action={s.items.length > 1 ? (sorting ? 'Listo' : 'Cambiar orden') : undefined}
        onAction={() => { setSorting(!sorting); setShow('all'); setGrouped(false); }} />
      {s.items.length === 0 ? (
        <Empty icon="table-plus" title="La tabla está vacía" text="Añade cada cosa en la que crees que vas a gastar: transporte, hotel, comida…" action="Añadir gasto" onAction={add} />
      ) : (
        <>
          {!sorting && (
            <>
              <Segmented value={show} onChange={setShow} options={[
                { value: 'all', label: 'Todos' }, { value: 'pending', label: 'Pendientes' }, { value: 'done', label: 'Realizados' },
              ]} />
              <Pressable onPress={() => setGrouped(!grouped)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <Icon name={grouped ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={grouped ? accent : C.dim} />
                <Txt size={13} color={C.dim}>Agrupar por categorías</Txt>
              </Pressable>
            </>
          )}
          {visible.length === 0 && <Card><Txt size={13} color={C.dim}>No hay gastos {show === 'done' ? 'realizados' : 'pendientes'}.</Txt></Card>}
          {groups.filter((g) => g.items.length).map((g) => (
            <Card key={g.key} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
              {grouped && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6 }}>
                  <Txt size={13} weight="semi">{cat(g.items[0])?.name}</Txt>
                  <Money cents={g.items.reduce((a, i) => a + i.estimated_cents, 0)} size={13} color={C.dim} />
                </View>
              )}
              <View style={{ flexDirection: 'row', paddingBottom: 2 }}>
                <Txt size={10} color={C.faint} style={{ flex: 1 }}>CONCEPTO</Txt>
                <Txt size={10} color={C.faint} style={{ width: 82, textAlign: 'right' }}>ESTIMADO</Txt>
                <Txt size={10} color={C.faint} style={{ width: 92, textAlign: 'right' }}>REAL</Txt>
              </View>
              {g.items.map(row)}
            </Card>
          ))}
          {show === 'all' && (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
              <Txt weight="bold" style={{ flex: 1 }}>Total</Txt>
              <View style={{ width: 82, alignItems: 'flex-end' }}><Money cents={s.estimated} size={14} weight="bold" fit /></View>
              <View style={{ width: 82, alignItems: 'flex-end' }}><Money cents={s.spent} size={14} weight="bold" fit /></View>
            </Card>
          )}
          <Button label="Añadir gasto" icon="plus" onPress={add} />
        </>
      )}

      {!!p.notes && (
        <>
          <Section title="Notas" />
          <Card><Txt size={14} color={C.dim} style={{ lineHeight: 20 }}>{p.notes}</Txt></Card>
        </>
      )}

      <Select<Plan['status']> label="Estado del plan" value={p.status} onChange={(v) => { mutate((db) => setPlanStatus(db, p.id, v)); }}
        options={[
          { value: 'auto', label: 'Automático (según las fechas)' },
          ...(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((x) => ({ value: x, label: STATUS[x].label })),
        ]} />
      <Button label="Eliminar plan" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />
    </Page>
  );
}
