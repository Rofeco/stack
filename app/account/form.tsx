import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { saveAccount } from '../../src/data/repo';
import { centsToInput, parseCents } from '../../src/domain/money';
import type { AccountType } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, ColorPicker, Field, goBack, IconPicker, Missing, Page, Select } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { ACCOUNT_ICONS, ACCOUNT_TYPES } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { SWATCHES } from '../../src/ui/theme';

export default function AccountForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const { symbol } = useMoney();
  const a = id ? data.accounts.find((x) => x.id === Number(id)) : undefined;
  const [name, setName] = useState(a?.name ?? '');
  const [type, setType] = useState<AccountType>(a?.type ?? 'bank');
  const [initial, setInitial] = useState(a ? centsToInput(a.initial_cents) : '');
  const [color, setColor] = useState(a?.color ?? SWATCHES[0]);
  const [icon, setIcon] = useState(a?.icon ?? 'bank');
  const busy = useRef(false);
  if (id && !a) return <Missing what="Esta cuenta" />;

  const save = async () => {
    if (busy.current) return;
    const cents = initial.trim() === '' ? 0 : parseCents(initial, true);
    if (cents == null) return dialog.alert('Revisa esto', 'El saldo inicial no es una cantidad válida. Ejemplo: 1.250,00');
    busy.current = true;
    const ok = await mutate((db) => saveAccount(db, { name, type, initial_cents: cents, color, icon }, a?.id));
    busy.current = false;
    if (ok) goBack();
  };

  return (
    <Page title={a ? 'Editar cuenta' : 'Nueva cuenta'}>
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Cuenta principal" maxLength={60} />
      <Select label="Tipo de cuenta" value={type} options={ACCOUNT_TYPES.map((t) => ({ ...t, color }))}
        onChange={(v) => { setType(v); if (!a) setIcon(ACCOUNT_TYPES.find((t) => t.value === v)!.icon); }} />
      <AmountField label="Saldo inicial" value={initial} onChange={setInitial} symbol={symbol} signed />
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} onChange={setIcon} icons={ACCOUNT_ICONS} color={color} />
      <Button label={a ? 'Guardar cambios' : 'Crear cuenta'} icon="check" onPress={save} />
    </Page>
  );
}
