import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { completePlanItem, reopenPlanItem, type PlanItemLink } from '../../src/data/repo';
import { formatDate, madridNow } from '../../src/domain/dates';
import { sortedTransactions } from '../../src/domain/finance';
import { centsToInput, parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, Card, goBack, Missing, Page, Select, Txt } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { accountOptions } from '../../src/ui/options';
import { DateField, TimeField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function CompletePlanItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const { symbol, fmt } = useMoney();
  const item = data.plan_items.find((x) => x.id === Number(id));
  const accounts = accountOptions(data, fmt);
  const [amount, setAmount] = useState(item ? centsToInput(item.real_cents ?? item.estimated_cents) : '');
  const [mode, setMode] = useState<PlanItemLink['mode']>('none');
  const [account, setAccount] = useState<number | null>(accounts[0]?.value ?? null);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(madridNow().time);
  const [txId, setTxId] = useState<number | null>(null);
  const busy = useRef(false);
  if (!item) return <Missing what="Este gasto previsto" />;

  const linked = data.transactions.find((t) => t.id === item.transaction_id);
  const taken = new Set(data.plan_items.map((i) => i.transaction_id));
  const free = sortedTransactions(data.transactions).filter((t) => t.type === 'expense' && !taken.has(t.id));

  const save = async () => {
    if (busy.current) return;
    let cents = parseCents(amount);
    if (!linked && mode === 'existing') {
      const t = free.find((x) => x.id === txId);
      if (!t) return dialog.alert('Revisa esto', 'Elige el movimiento que quieres vincular.');
      cents = t.amount_cents;
    }
    if (cents == null || cents < 0) return dialog.alert('Revisa esto', 'Escribe lo que has gastado realmente, por ejemplo 35.');
    busy.current = true;
    if (!linked && mode === 'new') {
      const twin = free.find((t) => t.amount_cents === cents && t.date === date);
      if (twin && !(await dialog.confirm({
        title: '¿No estará ya apuntado?', confirmLabel: 'Crear otro igualmente',
        message: `Ya tienes un gasto de ${fmt(cents)} ese día: «${twin.concept}». Si es el mismo, cancela y elige «Vincular uno que ya apunté».`,
      }))) {
        busy.current = false;
        return;
      }
    }
    const link: PlanItemLink = linked || mode === 'none' ? { mode: 'none' }
      : mode === 'new' ? { mode, account_id: account, date, time }
      : { mode, transaction_id: txId };
    const real = cents;
    const ok = await mutate((db) => completePlanItem(db, item.id, real, link));
    busy.current = false;
    if (ok) goBack();
  };

  const reopen = async () => {
    if (busy.current) return;
    const ok = await dialog.confirm({
      title: 'Volver a pendiente', confirmLabel: linked && item.tx_owned ? 'Quitar y eliminar el movimiento' : 'Volver a pendiente', destructive: true,
      message: !linked ? 'Se borrará el importe real de este gasto.'
        : item.tx_owned ? `Se borrará el importe real y se eliminará el movimiento de ${fmt(linked.amount_cents)} que se registró desde este plan. El saldo de la cuenta se ajustará.`
        : 'Se borrará el importe real y se desvinculará el movimiento. El movimiento no se elimina.',
    });
    if (ok && (await mutate((db) => reopenPlanItem(db, item.id)))) goBack();
  };

  return (
    <Page title={item.done ? 'Gasto realizado' : 'Marcar como realizado'}>
      <Card style={{ gap: 4 }}>
        <Txt weight="semi">{item.concept}</Txt>
        <Txt size={13} color={C.dim}>Estimado: {fmt(item.estimated_cents)}</Txt>
      </Card>
      {(linked || mode !== 'existing') && <AmountField label="Gastado realmente" value={amount} onChange={setAmount} symbol={symbol} />}
      {linked ? (
        <Card style={{ gap: 6 }}>
          <Txt weight="medium" color={C.green}>Vinculado a un movimiento real</Txt>
          <Txt size={13} color={C.dim} style={{ lineHeight: 19 }}>
            «{linked.concept}» · {formatDate(linked.date)} · {data.accounts.find((a) => a.id === linked.account_id)?.name}. Si cambias el importe, se actualiza ese mismo movimiento; no se crea otro.
          </Txt>
        </Card>
      ) : (
        <>
          <Select label="¿Registrarlo en tus cuentas?" value={mode} onChange={setMode} options={[
            { value: 'none', label: 'Solo en el plan', icon: 'clipboard-check-outline', detail: 'No cambia ningún saldo' },
            { value: 'new', label: 'Registrar como gasto real', icon: 'bank-minus', detail: 'Crea un movimiento y descuenta de la cuenta' },
            { value: 'existing', label: 'Vincular uno que ya apunté', icon: 'link-variant', detail: 'Usa un gasto que ya está en Activity' },
          ]} />
          {mode === 'new' && (
            <>
              <Select label="Cuenta desde la que has pagado" value={account} onChange={setAccount} options={accounts} placeholder={accounts.length ? 'Seleccionar' : 'Crea antes una cuenta'} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1.25 }}><DateField label="Fecha" value={date} onChange={setDate} max={today} /></View>
                <View style={{ flex: 1 }}><TimeField label="Hora" value={time} onChange={setTime} /></View>
              </View>
            </>
          )}
          {mode === 'existing' && (
            <Select label="Movimiento" value={txId} onChange={setTxId} placeholder={free.length ? 'Elegir movimiento' : 'No hay gastos sin vincular'}
              options={free.slice(0, 100).map((t) => ({ value: t.id, label: t.concept, detail: `${formatDate(t.date)} · ${fmt(t.amount_cents)}` }))} />
          )}
        </>
      )}
      <Button label={item.done ? 'Guardar cambios' : 'Marcar como realizado'} icon="check" onPress={save} />
      {!!item.done && <Button label="Volver a pendiente" icon="undo" variant="ghost" onPress={reopen} />}
    </Page>
  );
}
