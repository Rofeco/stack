import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { saveTransaction } from '../../src/data/repo';
import { madridNow } from '../../src/domain/dates';
import { centsToInput, parseCents } from '../../src/domain/money';
import type { TxType } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Empty, Field, goBack, Missing, Page, Segmented, Select } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { accountOptions, categoryOptions } from '../../src/ui/options';
import { DateField, TimeField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function TransactionForm() {
  const p = useLocalSearchParams<{ id?: string; type?: string; account?: string }>();
  const { data, today, mutate } = useStore();
  const { symbol, fmt } = useMoney();
  const dialog = useDialog();
  const existing = p.id ? data.transactions.find((t) => t.id === Number(p.id)) : undefined;
  const accounts = accountOptions(data, fmt);

  const [type, setType] = useState<TxType>(existing?.type ?? (['income', 'expense', 'transfer'].includes(p.type ?? '') ? (p.type as TxType) : 'expense'));
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount_cents) : '');
  const [concept, setConcept] = useState(existing?.concept ?? '');
  const [category, setCategory] = useState<number | null>(existing?.category_id ?? null);
  const [account, setAccount] = useState<number | null>(existing?.account_id ?? (p.account ? Number(p.account) : accounts[0]?.value ?? null));
  const [to, setTo] = useState<number | null>(existing?.to_account_id ?? null);
  const [date, setDate] = useState(existing?.date ?? today);
  const [time, setTime] = useState(existing?.time ?? madridNow().time);
  const [description, setDescription] = useState(existing?.description ?? '');
  const busy = useRef(false);

  if (p.id && !existing) return <Missing what="Este movimiento" />;
  if (accounts.length === 0)
    return (
      <Page title="Nuevo movimiento">
        <Empty icon="wallet-plus-outline" title="Primero, una cuenta" text="Todo movimiento pertenece a una cuenta. Crea una y vuelve aquí." action="Crear cuenta" onAction={() => router.replace('/account/form')} />
      </Page>
    );

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(amount);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe un importe válido mayor que cero, por ejemplo 12,50.');
    busy.current = true;
    const ok = await mutate((db) =>
      saveTransaction(db, {
        type, amount_cents: cents, concept, date, time, description,
        category_id: type === 'transfer' ? null : category,
        account_id: account, to_account_id: type === 'transfer' ? to : null,
      }, existing?.id),
    );
    busy.current = false;
    if (ok) goBack();
  };

  return (
    <Page title={existing ? 'Editar movimiento' : 'Nuevo movimiento'}>
      <Segmented value={type} onChange={(v) => { setType(v); setCategory(null); }} options={[
        { value: 'income', label: 'Ingreso' }, { value: 'expense', label: 'Gasto' }, { value: 'transfer', label: 'Transferencia' },
      ]} />
      <AmountField value={amount} onChange={setAmount} symbol={symbol} color={type === 'income' ? C.green : type === 'expense' ? C.red : C.text} />
      <Field label={type === 'transfer' ? 'Concepto (opcional)' : 'Concepto'} value={concept} onChangeText={setConcept} maxLength={120}
        placeholder={type === 'income' ? 'Nómina de diciembre' : type === 'expense' ? 'Compra semanal' : 'Ahorro del mes'} />
      {type !== 'transfer' && <Select label="Categoría" value={category} onChange={setCategory} options={categoryOptions(data, type, existing?.category_id)} />}
      <Select label={type === 'transfer' ? 'Desde' : 'Cuenta'} value={account} onChange={setAccount} options={accounts} />
      {type === 'transfer' && <Select label="Hacia" value={to} onChange={setTo} options={accounts.filter((a) => a.value !== account)} placeholder="Cuenta de destino" />}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1.25 }}><DateField label="Fecha" value={date} onChange={setDate} max={today} /></View>
        <View style={{ flex: 1 }}><TimeField label="Hora" value={time} onChange={setTime} /></View>
      </View>
      <Field label="Descripción (opcional)" value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="Notas" />
      <Button label={existing ? 'Guardar cambios' : 'Guardar movimiento'} icon="check" onPress={save} />
    </Page>
  );
}
