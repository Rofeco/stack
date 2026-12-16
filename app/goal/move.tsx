import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { addContribution } from '../../src/data/repo';
import * as F from '../../src/domain/finance';
import { parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Field, goBack, Missing, Page, Select, Txt } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function GoalMove() {
  const p = useLocalSearchParams<{ id: string; mode: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const { symbol, fmt } = useMoney();
  const withdraw = p.mode === 'withdraw';
  const g = data.goals.find((x) => x.id === Number(p.id));

  const balances = F.accountBalances(data);
  const reserved = F.reservedByAccount(data);
  const mine = F.goalProgress(data, Number(p.id)).byAccount;
  const options = data.accounts
    .filter((a) => (withdraw ? (mine.get(a.id) ?? 0) > 0 : !a.archived))
    .map((a) => ({
      value: a.id, label: a.name, icon: a.icon, color: a.color,
      detail: withdraw ? `${fmt(mine.get(a.id) ?? 0)} reservados aquí` : `${fmt((balances.get(a.id) ?? 0) - (reserved.get(a.id) ?? 0))} sin reservar`,
    }));

  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState<number | null>(options[0]?.value ?? null);
  const [note, setNote] = useState('');
  const busy = useRef(false);
  if (!g) return <Missing what="Este objetivo" />;

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(amount);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe un importe válido mayor que cero.');
    busy.current = true;
    const ok = await mutate((db) => addContribution(db, g.id, account, withdraw ? -cents : cents, note));
    busy.current = false;
    if (ok) goBack();
  };

  return (
    <Page title={withdraw ? 'Retirar del objetivo' : 'Añadir al objetivo'}>
      <Txt color={C.dim} style={{ lineHeight: 21 }}>
        {withdraw
          ? `El dinero deja de estar reservado para «${g.name}» y vuelve a contar como disponible. No sale de tu cuenta.`
          : `El dinero se queda en tu cuenta, pero pasa a estar reservado para «${g.name}». Tu patrimonio total no cambia.`}
      </Txt>
      <AmountField value={amount} onChange={setAmount} symbol={symbol} color={withdraw ? C.red : C.green} />
      <Select label={withdraw ? 'Liberar en la cuenta' : 'Reservar desde la cuenta'} value={account} onChange={setAccount} options={options} />
      <Field label="Nota (opcional)" value={note} onChangeText={setNote} maxLength={200} placeholder={withdraw ? 'Motivo' : 'Ahorro de diciembre'} />
      <Button label={withdraw ? 'Retirar' : 'Reservar'} icon="check" onPress={save} />
    </Page>
  );
}
