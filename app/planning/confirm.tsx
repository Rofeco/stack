import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { confirmScheduled, skipScheduled } from '../../src/data/repo';
import { formatDate, madridNow } from '../../src/domain/dates';
import { nextOccurrence } from '../../src/domain/finance';
import { centsToInput, parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Card, goBack, Missing, Page, Select, Txt } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { accountOptions } from '../../src/ui/options';
import { DateField, TimeField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function PlanningConfirm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const { symbol, fmt } = useMoney();
  const s = data.scheduled.find((x) => x.id === Number(id));
  // La ocurrencia se fija al abrir la pantalla: es la que se confirmará, y solo una vez.
  const [occurrence] = useState(() => (s ? nextOccurrence(s, data.transactions)?.date ?? null : null));
  const [amount, setAmount] = useState(s ? centsToInput(s.amount_cents) : '');
  const [account, setAccount] = useState<number | null>(s?.account_id ?? null);
  const [date, setDate] = useState(occurrence && occurrence < today ? occurrence : today);
  const [time, setTime] = useState(madridNow().time);
  const busy = useRef(false);
  if (!s || !occurrence) return <Missing what="Este vencimiento" />;
  const income = s.type === 'income';

  const confirm = async () => {
    if (busy.current) return;
    const cents = parseCents(amount);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe un importe válido mayor que cero.');
    busy.current = true;
    const ok = await mutate((db) => confirmScheduled(db, s.id, occurrence, { amount_cents: cents, date, time, account_id: account }));
    if (ok) goBack();
    else busy.current = false;
  };

  const skip = async () => {
    if (busy.current) return;
    if (!(await dialog.confirm({ title: 'Omitir vencimiento', message: `No se registrará ningún movimiento para el ${formatDate(occurrence)}.${s.frequency === 'once' ? ' Al ser de una sola vez, la programación quedará finalizada.' : ''}`, confirmLabel: 'Omitir', destructive: true }))) return;
    busy.current = true;
    if (await mutate((db) => skipScheduled(db, s.id, occurrence))) goBack();
    else busy.current = false;
  };

  return (
    <Page title={income ? 'Marcar como cobrado' : 'Marcar como pagado'}>
      <Card style={{ gap: 6 }}>
        <Txt size={18} weight="semi">{s.concept}</Txt>
        <Txt size={13} color={occurrence < today ? C.amber : C.dim}>Vencimiento previsto: {formatDate(occurrence)}</Txt>
      </Card>
      <AmountField label="Importe real" value={amount} onChange={setAmount} symbol={symbol} color={income ? C.green : C.red} />
      <Select label="Cuenta" value={account} onChange={setAccount} options={accountOptions(data, fmt)} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1.25 }}><DateField label={income ? 'Fecha de cobro' : 'Fecha de pago'} value={date} onChange={setDate} max={today} /></View>
        <View style={{ flex: 1 }}><TimeField label="Hora" value={time} onChange={setTime} /></View>
      </View>
      <Button label={income ? 'Confirmar cobro' : 'Confirmar pago'} icon="check" onPress={confirm} />
      <Button label="Omitir este vencimiento" icon="skip-next" variant="ghost" onPress={skip} />
    </Page>
  );
}
