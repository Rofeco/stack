import React, { useState } from 'react';
import { View } from 'react-native';
import { formatDay } from '../../src/domain/dates';
import { flows, sortedTransactions } from '../../src/domain/finance';
import type { TxType } from '../../src/domain/types';
import { Button, Card, Empty, Field, IconButton, Segmented, Select, Sheet, TabScreen, Txt, useAccent } from '../../src/ui/kit';
import { Money, TxRow } from '../../src/ui/money';
import { DateField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

const norm = (s: string) => s.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
const PAGE = 100;

export default function Activity() {
  const { data, today } = useStore();
  const accent = useAccent();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<TxType | 'all'>('all');
  const [category, setCategory] = useState(0);
  const [account, setAccount] = useState(0);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const q = norm(query.trim());
  const list = sortedTransactions(data.transactions).filter(
    (t) =>
      (type === 'all' || t.type === type) &&
      (!category || t.category_id === category) &&
      (!account || t.account_id === account || t.to_account_id === account) &&
      (!from || t.date >= from) &&
      (!to || t.date <= to) &&
      (!q || norm(`${t.concept} ${t.description}`).includes(q)),
  );
  const sum = flows(list, '0000-00-00', '9999-99-99');
  const active = [category, account, from, to].filter(Boolean).length;
  const shown = list.slice(0, limit);
  const days = [...new Set(shown.map((t) => t.date))];

  const clear = () => {
    setCategory(0);
    setAccount(0);
    setFrom(null);
    setTo(null);
  };

  return (
    <TabScreen title="Activity" subtitle="Movimientos"
      right={
        <View>
          <IconButton icon="tune-variant" label="Filtros" color={active ? accent : C.text} onPress={() => setOpen(true)} />
          {active > 0 && (
            <View pointerEvents="none" style={{ position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}>
              <Txt size={11} weight="bold">{active}</Txt>
            </View>
          )}
        </View>
      }>
      <Field label="Buscar" value={query} onChangeText={setQuery} placeholder="Nombre o concepto" />
      <Segmented value={type} onChange={setType} options={[
        { value: 'all', label: 'Todo' }, { value: 'income', label: 'Ingresos' },
        { value: 'expense', label: 'Gastos' }, { value: 'transfer', label: 'Traspasos' },
      ]} />
      {list.length > 0 && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
          <Txt size={12} color={C.dim}>{list.length} {list.length === 1 ? 'movimiento' : 'movimientos'}</Txt>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Money cents={sum.income} size={12} color={C.green} signed />
            <Money cents={-sum.expense} size={12} color={C.red} signed />
          </View>
        </View>
      )}
      {list.length === 0 ? (
        data.transactions.length === 0 ? (
          <Empty icon="receipt" title="Aún no hay movimientos" text="Registra un ingreso, un gasto o una transferencia con el botón +." />
        ) : (
          <Empty icon="magnify" title="Sin resultados" text="Ningún movimiento coincide con la búsqueda o los filtros." action={active ? 'Quitar filtros' : undefined} onAction={clear} />
        )
      ) : (
        days.map((d) => (
          <View key={d} style={{ gap: 8 }}>
            <Txt size={12} weight="medium" color={C.faint} style={{ marginLeft: 4 }}>{formatDay(d, today)}</Txt>
            <Card style={{ paddingVertical: 4 }}>
              {shown.filter((t) => t.date === d).map((t) => <TxRow key={t.id} tx={t} accountId={account || undefined} />)}
            </Card>
          </View>
        ))
      )}
      {list.length > limit && <Button label="Cargar más" variant="ghost" onPress={() => setLimit(limit + PAGE)} />}

      <Sheet visible={open} onClose={() => setOpen(false)} title="Filtros">
        <View style={{ gap: 16, padding: 4 }}>
          <Select label="Categoría" value={category} onChange={setCategory}
            options={[{ value: 0, label: 'Todas' }, ...data.categories.map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color, detail: c.kind === 'income' ? 'Ingreso' : 'Gasto' }))]} />
          <Select label="Cuenta" value={account} onChange={setAccount}
            options={[{ value: 0, label: 'Todas' }, ...data.accounts.map((a) => ({ value: a.id, label: a.name, icon: a.icon, color: a.color, detail: a.archived ? 'Archivada' : undefined }))]} />
          <DateField label="Desde" value={from} onChange={setFrom} onClear={() => setFrom(null)} placeholder="Cualquier fecha" max={to ?? undefined} />
          <DateField label="Hasta" value={to} onChange={setTo} onClear={() => setTo(null)} placeholder="Cualquier fecha" min={from ?? undefined} />
          <Button label="Ver resultados" onPress={() => setOpen(false)} />
          {active > 0 && <Button label="Quitar filtros" variant="ghost" onPress={clear} />}
        </View>
      </Sheet>
    </TabScreen>
  );
}
