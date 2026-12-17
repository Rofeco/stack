import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { deletePlan, movePlanItem, setPlanStatus } from '../../src/data/repo';
import { formatDate, formatShort } from '../../src/domain/dates';
import { byCategory, planStatus, planSummary } from '../../src/domain/plans';
import type { Plan, PlanItem } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, Empty, goBack, Icon, IconBadge, IconButton, Missing, Page, Progress, Section, Segmented, Select, Txt, useAccent } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { PlanItemSheet } from '../../src/ui/planItemSheet';
import { kindOf, STATUS } from '../../src/ui/plans';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const accent = useAccent();
  const [show, setShow] = useState<'all' | 'pending' | 'done'>('all');
  const [only, setOnly] = useState<number | null>(null);
  const [grouped, setGrouped] = useState(false);
  const [sorting, setSorting] = useState(false);
  // null = cerrado; 0 = gasto nuevo; otro número = id del gasto que se edita
  const [editing, setEditing] = useState<number | null>(null);
  const p = data.plans.find((x) => x.id === Number(id));
  if (!p) return <Missing what="Este plan" />;

  const s = planSummary(p, data.plan_items);
  const k = kindOf(p.kind);
  const st = STATUS[planStatus(p, today)];
  const cats = byCategory(s.items);
  const filterCat = cats.some((g) => g.category_id === only) ? only : null;
  const visible = s.items.filter((i) => (show === 'all' || (show === 'done') === !!i.done) && (filterCat === null || i.category_id === filterCat));
  const catOf = (cid: number) => data.categories.find((c) => c.id === cid);
  const groups = grouped
    ? [...new Set(visible.map((i) => i.category_id))].map((c) => ({ key: c, items: visible.filter((i) => i.category_id === c) }))
    : [{ key: 0, items: visible }];
  const count = s.items.length;

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar plan', confirmLabel: 'Eliminar', destructive: true,
      message: `Se eliminará «${p.name}» con todos sus gastos. Los movimientos reales que hayas registrado se conservan.`,
    });
    if (ok && (await mutate((db) => deletePlan(db, p.id)))) goBack();
  };

  const row = (i: PlanItem, n: number) => {
    const c = catOf(i.category_id);
    const real = i.real_cents ?? 0;
    return (
      <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, borderTopWidth: n ? 1 : 0, borderTopColor: C.border }}>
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
            style={{ width: 36, height: 36, borderRadius: 12, borderWidth: 1.5, borderColor: i.done ? C.green : C.faint, backgroundColor: i.done ? C.green + '22' : C.surface2, alignItems: 'center', justifyContent: 'center' }}>
            {!!i.done && <Icon name="check" size={21} color={C.green} />}
          </Pressable>
        )}
        <Pressable style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="button" accessibilityLabel={`Editar ${i.concept}`}
          onPress={() => setEditing(i.id)}>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Txt weight="medium" lines={2}>{i.concept}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {c && <Icon name={c.icon} size={13} color={c.color} />}
              <Txt size={11} color={C.dim} lines={1} style={{ flexShrink: 1 }}>{c?.name}{i.date ? ` · ${formatShort(i.date)}` : ''}{i.transaction_id !== null ? ' · en tus cuentas' : ''}</Txt>
            </View>
            {!!i.notes && <Txt size={11} color={C.faint} lines={2}>{i.notes}</Txt>}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2, maxWidth: 130 }}>
            <Money cents={i.done ? real : i.estimated_cents} size={16} fit color={i.done ? (real > i.estimated_cents ? C.red : C.green) : C.text} />
            {i.done ? (
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <Txt size={10} color={C.faint}>previsto</Txt>
                <Money cents={i.estimated_cents} size={10} weight="regular" color={C.faint} />
              </View>
            ) : <Txt size={10} color={C.faint}>pendiente</Txt>}
          </View>
        </Pressable>
      </View>
    );
  };

  const chip = (value: number | null, label: string) => (
    <Pressable key={String(value)} onPress={() => setOnly(value)} accessibilityRole="button" accessibilityLabel={`Filtrar: ${label}`} accessibilityState={{ selected: value === filterCat }}
      style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, backgroundColor: value === filterCat ? accent : C.surface, borderWidth: 1, borderColor: value === filterCat ? accent : C.border }}>
      <Txt size={12} weight="semi" color={value === filterCat ? '#fff' : C.dim}>{label}</Txt>
    </Pressable>
  );

  return (
    <Page title={p.name} right={<IconButton icon="pencil-outline" label="Editar plan" onPress={() => router.push(`/plan/form?id=${p.id}`)} />}
      footer={<Button label="Añadir gasto" icon="plus" onPress={() => setEditing(0)} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconBadge icon={k.icon} color={k.color} size={38} />
        <View style={{ flex: 1, gap: 1 }}>
          <Txt size={14} weight="semi">{p.start_date === p.end_date ? formatDate(p.start_date) : `${formatDate(p.start_date)} — ${formatDate(p.end_date)}`}</Txt>
          <Txt size={12} color={C.dim}>{k.label} · <Txt size={12} weight="semi" color={st.color}>{st.label}</Txt></Txt>
        </View>
      </View>
      {!!p.description && <Txt size={14} color={C.dim} style={{ lineHeight: 20 }}>{p.description}</Txt>}

      <Card style={{ gap: 12, borderColor: k.color + '55' }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Txt size={11} color={C.dim}>Total estimado</Txt>
            <Money cents={s.estimated} size={26} weight="bold" fit />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Txt size={11} color={C.dim}>Total real gastado</Txt>
            <Money cents={s.spent} size={26} weight="bold" fit color={C.green} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt size={12} color={C.dim}>Diferencia (previsto − gastado)</Txt>
          <Money cents={s.difference} size={15} color={s.difference < 0 ? C.red : C.text} />
        </View>
        <Txt size={12} color={C.dim}>{count} {count === 1 ? 'gasto' : 'gastos'} · {s.pending} {s.pending === 1 ? 'pendiente' : 'pendientes'} · {s.done} {s.done === 1 ? 'realizado' : 'realizados'}</Txt>
        {s.done > 0 && s.savedVsEstimate !== 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}>
            <Txt size={13} color={s.savedVsEstimate > 0 ? C.green : C.red}>{s.savedVsEstimate > 0 ? 'Has gastado' : 'Te has pasado'}</Txt>
            <Money cents={Math.abs(s.savedVsEstimate)} size={13} color={s.savedVsEstimate > 0 ? C.green : C.red} />
            <Txt size={13} color={s.savedVsEstimate > 0 ? C.green : C.red}>{s.savedVsEstimate > 0 ? 'menos de lo previsto' : 'de lo previsto'}</Txt>
          </View>
        )}
        {p.budget_cents !== null && (
          <View style={{ gap: 7, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }}>
            <Progress ratio={s.spent / p.budget_cents} color={s.spent > p.budget_cents ? C.red : k.color} height={9} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt size={12} color={C.dim}>{s.percent} % del tope</Txt>
              <View style={{ flexDirection: 'row', gap: 5 }}>
                <Txt size={12} color={C.dim}>Quedan</Txt>
                <Money cents={s.remaining!} size={12} color={s.remaining! < 0 ? C.red : C.green} />
                <Txt size={12} color={C.dim}>de</Txt>
                <Money cents={p.budget_cents} size={12} color={C.dim} />
              </View>
            </View>
          </View>
        )}
      </Card>

      {s.estimateOverBudget > 0 && (
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: C.amber + '66' }}>
          <Icon name="alert-outline" size={26} color={C.amber} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt weight="semi" color={C.amber}>Lo estimado supera tu tope</Txt>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              <Txt size={12} color={C.dim}>Te pasas en</Txt>
              <Money cents={s.estimateOverBudget} size={12} color={C.amber} />
            </View>
          </View>
        </Card>
      )}

      <Section title="Desglose de gastos" action={count > 1 ? (sorting ? 'Listo' : 'Cambiar orden') : undefined}
        onAction={() => { setSorting(!sorting); setShow('all'); setOnly(null); setGrouped(false); }} />
      {count === 0 ? (
        <Empty icon="playlist-plus" title="Todavía no has apuntado ningún gasto" text="Ve añadiendo uno a uno: billete de ida, hotel, comida… El total se calcula solo." />
      ) : (
        <>
          {!sorting && (
            <>
              <Segmented value={show} onChange={setShow} options={[
                { value: 'all', label: 'Todos' }, { value: 'pending', label: 'Pendientes' }, { value: 'done', label: 'Realizados' },
              ]} />
              {cats.length > 1 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {chip(null, 'Todas')}
                  {cats.map((g) => chip(g.category_id, catOf(g.category_id)?.name ?? ''))}
                </View>
              )}
              <Pressable onPress={() => setGrouped(!grouped)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}>
                <Icon name={grouped ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={grouped ? accent : C.dim} />
                <Txt size={13} color={C.dim}>Agrupar por categorías</Txt>
              </Pressable>
            </>
          )}
          {visible.length === 0 && <Card><Txt size={13} color={C.dim}>No hay gastos con este filtro.</Txt></Card>}
          {groups.filter((g) => g.items.length).map((g) => (
            <Card key={g.key} style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
              {grouped && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 2 }}>
                  <Txt size={13} weight="semi">{catOf(g.key)?.name}</Txt>
                  <Money cents={g.items.reduce((a, i) => a + i.estimated_cents, 0)} size={13} color={C.dim} />
                </View>
              )}
              {g.items.map(row)}
            </Card>
          ))}

          <Section title="Por categorías" />
          <Card style={{ gap: 14 }}>
            {cats.map((g) => {
              const c = catOf(g.category_id);
              return (
                <View key={g.category_id} style={{ gap: 7 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                    <IconBadge icon={c?.icon ?? 'tag'} color={c?.color ?? accent} size={30} />
                    <Txt size={13} weight="medium" style={{ flex: 1 }} lines={1}>{c?.name}</Txt>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Money cents={g.estimated} size={14} />
                      {g.spent > 0 && (
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          <Txt size={10} color={C.faint}>real</Txt>
                          <Money cents={g.spent} size={10} weight="regular" color={C.green} />
                        </View>
                      )}
                    </View>
                  </View>
                  <Progress ratio={g.estimated / s.estimated} color={c?.color ?? accent} height={5} />
                </View>
              );
            })}
          </Card>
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

      {editing !== null && (
        <PlanItemSheet key={editing} planId={p.id} item={s.items.find((i) => i.id === editing) ?? null}
          lastCategory={s.items.reduce<PlanItem | null>((m, i) => (!m || i.id > m.id ? i : m), null)?.category_id ?? null}
          onClose={() => setEditing(null)} />
      )}
    </Page>
  );
}
