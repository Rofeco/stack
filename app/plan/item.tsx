import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { deletePlanItem, savePlanItem } from '../../src/data/repo';
import { centsToInput, parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Field, goBack, Missing, Page, Select } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { categoryOptions } from '../../src/ui/options';
import { DateField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function PlanItemForm() {
  const q = useLocalSearchParams<{ plan: string; id?: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const { symbol } = useMoney();
  const planId = Number(q.plan);
  const item = q.id ? data.plan_items.find((x) => x.id === Number(q.id)) : undefined;
  const [concept, setConcept] = useState(item?.concept ?? '');
  const [category, setCategory] = useState<number | null>(item?.category_id ?? null);
  const [amount, setAmount] = useState(item ? centsToInput(item.estimated_cents) : '');
  const [date, setDate] = useState<string | null>(item?.date ?? null);
  const [notes, setNotes] = useState(item?.notes ?? '');
  const busy = useRef(false);
  if (!data.plans.some((p) => p.id === planId)) return <Missing what="Este plan" />;
  if (q.id && !item) return <Missing what="Este gasto previsto" />;

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(amount);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe una cantidad estimada válida, por ejemplo 40.');
    busy.current = true;
    const ok = await mutate((db) => savePlanItem(db, planId, { concept, category_id: category, estimated_cents: cents, date, notes }, item?.id));
    busy.current = false;
    if (ok) goBack();
  };

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar gasto previsto', confirmLabel: 'Eliminar', destructive: true,
      message: item!.transaction_id !== null
        ? `Se quitará «${item!.concept}» del plan. El movimiento real que tiene vinculado se conserva en Activity.`
        : `Se quitará «${item!.concept}» del plan.`,
    });
    if (ok && (await mutate((db) => deletePlanItem(db, item!.id)))) goBack();
  };

  return (
    <Page title={item ? 'Editar gasto previsto' : 'Nuevo gasto previsto'}>
      <Field label="Concepto" value={concept} onChangeText={setConcept} placeholder="Hotel" maxLength={120} />
      <AmountField label="Cantidad estimada" value={amount} onChange={setAmount} symbol={symbol} />
      <Select label="Categoría" value={category} onChange={setCategory} options={categoryOptions(data, 'expense', item?.category_id)} />
      <DateField label="Fecha prevista (opcional)" value={date} onChange={setDate} onClear={() => setDate(null)} placeholder="Sin fecha" />
      <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} multiline maxLength={1000} placeholder="Detalles" />
      <Button label={item ? 'Guardar cambios' : 'Añadir al plan'} icon="check" onPress={save} />
      {item && <Button label="Eliminar" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />}
    </Page>
  );
}
