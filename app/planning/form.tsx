import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { cancelScheduled, saveScheduled } from '../../src/data/repo';
import { nextOccurrence } from '../../src/domain/finance';
import { centsToInput, parseCents } from '../../src/domain/money';
import type { FlowType, Frequency } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Empty, Field, goBack, Missing, Page, Segmented, Select } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { accountOptions, categoryOptions, FREQUENCIES } from '../../src/ui/options';
import { DateField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function PlanningForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const { symbol, fmt } = useMoney();
  const s = id ? data.scheduled.find((x) => x.id === Number(id)) : undefined;
  const accounts = accountOptions(data, fmt);
  const [type, setType] = useState<FlowType>(s?.type ?? 'expense');
  const [amount, setAmount] = useState(s ? centsToInput(s.amount_cents) : '');
  const [concept, setConcept] = useState(s?.concept ?? '');
  const [category, setCategory] = useState<number | null>(s?.category_id ?? null);
  const [account, setAccount] = useState<number | null>(s?.account_id ?? accounts[0]?.value ?? null);
  const [date, setDate] = useState(() => (s && nextOccurrence(s, data.transactions)?.date) || today);
  const [frequency, setFrequency] = useState<Frequency>(s?.frequency ?? 'monthly');
  const busy = useRef(false);

  if (id && !s) return <Missing what="Esta programación" />;
  if (accounts.length === 0)
    return (
      <Page title="Programar movimiento">
        <Empty icon="wallet-plus-outline" title="Primero, una cuenta" text="Los movimientos programados se asocian a una cuenta." action="Crear cuenta" onAction={() => router.replace('/account/form')} />
      </Page>
    );

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(amount);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe un importe válido mayor que cero.');
    busy.current = true;
    const ok = await mutate((db) => saveScheduled(db, { concept, amount_cents: cents, type, category_id: category, account_id: account, date, frequency }, s?.id));
    busy.current = false;
    if (ok) goBack();
  };

  const cancel = async () => {
    if (await dialog.confirm({ title: 'Cancelar programación', message: `«${s!.concept}» dejará de generar vencimientos. Los movimientos ya confirmados no cambian.`, confirmLabel: 'Cancelar programación', destructive: true }))
      if (await mutate((db) => cancelScheduled(db, s!.id))) goBack();
  };

  return (
    <Page title={s ? 'Editar programación' : 'Programar movimiento'}>
      <Segmented value={type} onChange={(v) => { setType(v); setCategory(null); }} options={[
        { value: 'income', label: 'Ingreso' }, { value: 'expense', label: 'Gasto' },
      ]} />
      <AmountField value={amount} onChange={setAmount} symbol={symbol} color={type === 'income' ? C.green : C.red} />
      <Field label="Concepto" value={concept} onChangeText={setConcept} maxLength={120} placeholder={type === 'income' ? 'Nómina' : 'Spotify'} />
      <Select label="Categoría" value={category} onChange={setCategory} options={categoryOptions(data, type, s?.category_id)} />
      <Select label="Cuenta asociada" value={account} onChange={setAccount} options={accounts} />
      <DateField label={s ? 'Próxima fecha prevista' : 'Fecha prevista'} value={date} onChange={setDate} />
      <Select label="Frecuencia" value={frequency} onChange={setFrequency} options={FREQUENCIES} />
      <Button label={s ? 'Guardar cambios' : 'Programar'} icon="check" onPress={save} />
      {s && s.active === 1 && <Button label="Cancelar programación" icon="calendar-remove-outline" variant="ghost" color={C.red} onPress={cancel} />}
    </Page>
  );
}
