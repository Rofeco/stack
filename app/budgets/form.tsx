import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { deleteBudget, saveBudget } from '../../src/data/repo';
import { centsToInput, parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, goBack, Missing, Page, Select } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { categoryOptions } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function BudgetForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const { symbol } = useMoney();
  const b = id ? data.budgets.find((x) => x.id === Number(id)) : undefined;
  const [category, setCategory] = useState<number | null>(b?.category_id ?? null);
  const [limit, setLimit] = useState(b ? centsToInput(b.limit_cents) : '');
  const busy = useRef(false);
  if (id && !b) return <Missing what="Este presupuesto" />;

  const taken = new Set(data.budgets.filter((x) => x.id !== b?.id).map((x) => x.category_id));
  const options = categoryOptions(data, 'expense', b?.category_id).filter((o) => !taken.has(o.value));

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(limit);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe un límite válido mayor que cero.');
    busy.current = true;
    const ok = await mutate((db) => saveBudget(db, category, cents, b?.id));
    busy.current = false;
    if (ok) goBack();
  };

  const remove = async () => {
    if (await dialog.confirm({ title: 'Eliminar presupuesto', message: 'Se quitará el límite mensual. Tus gastos no se tocan.', confirmLabel: 'Eliminar', destructive: true }))
      if (await mutate((db) => deleteBudget(db, b!.id))) goBack();
  };

  return (
    <Page title={b ? 'Editar presupuesto' : 'Nuevo presupuesto'}>
      <Select label="Categoría de gasto" value={category} onChange={setCategory} options={options} />
      <AmountField label="Límite mensual" value={limit} onChange={setLimit} symbol={symbol} />
      <Button label={b ? 'Guardar cambios' : 'Crear presupuesto'} icon="check" onPress={save} />
      {b && <Button label="Eliminar presupuesto" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />}
    </Page>
  );
}
