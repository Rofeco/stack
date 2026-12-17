import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { savePlan } from '../../src/data/repo';
import { centsToInput, parseCents } from '../../src/domain/money';
import type { PlanKind } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Field, goBack, Missing, Page, Select, Txt } from '../../src/ui/kit';
import { C } from '../../src/ui/theme';
import { useMoney } from '../../src/ui/money';
import { DateField } from '../../src/ui/pickers';
import { PLAN_KINDS } from '../../src/ui/plans';
import { useStore } from '../../src/ui/store';

export default function PlanForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const { symbol } = useMoney();
  const p = id ? data.plans.find((x) => x.id === Number(id)) : undefined;
  const [name, setName] = useState(p?.name ?? '');
  const [description, setDescription] = useState(p?.description ?? '');
  const [kind, setKind] = useState<PlanKind>(p?.kind ?? 'trip');
  const [start, setStart] = useState(p?.start_date ?? today);
  const [end, setEnd] = useState(p?.end_date ?? today);
  const [budget, setBudget] = useState(p?.budget_cents ? centsToInput(p.budget_cents) : '');
  const [notes, setNotes] = useState(p?.notes ?? '');
  const busy = useRef(false);
  if (id && !p) return <Missing what="Este plan" />;

  const save = async () => {
    if (busy.current) return;
    const cents = budget.trim() ? parseCents(budget) : null;
    if (budget.trim() && (cents == null || cents <= 0)) return dialog.alert('Revisa esto', 'Escribe un presupuesto válido, por ejemplo 200, o déjalo vacío.');
    busy.current = true;
    let newPlan = 0;
    const ok = await mutate(async (db) => {
      newPlan = await savePlan(db, { name, description, kind, start_date: start, end_date: end, budget_cents: cents, notes }, p?.id);
    });
    busy.current = false;
    if (!ok) return;
    if (p) goBack();
    else router.replace(`/plan/${newPlan}`);
  };

  return (
    <Page title={p ? 'Editar plan' : 'Nuevo plan de gasto'}>
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Viaje a Valencia" maxLength={80} />
      <Select label="Tipo de ocasión" value={kind} onChange={setKind} options={PLAN_KINDS} />
      <DateField label="Fecha de inicio" value={start} onChange={(v) => { setStart(v); if (end < v) setEnd(v); }} />
      <DateField label="Fecha de finalización" value={end} onChange={setEnd} min={start} />
      <Txt size={13} color={C.dim} style={{ lineHeight: 19 }}>El total no lo tienes que poner tú: después añades los gastos uno a uno y se suma solo.</Txt>
      <Field label="Descripción (opcional)" value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="De qué va el plan" />
      <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} multiline maxLength={2000} placeholder="Reservas, direcciones, cosas que no olvidar…" />
      <AmountField label="Tope de gasto (opcional)" value={budget} onChange={setBudget} symbol={symbol} />
      <Txt size={12} color={C.faint} style={{ marginTop: -8 }}>Solo si quieres que te avise cuando los gastos previstos pasen de una cifra.</Txt>
      <Button label={p ? 'Guardar cambios' : 'Crear plan'} icon="check" onPress={save} />
    </Page>
  );
}
