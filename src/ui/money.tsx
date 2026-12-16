/** Cifras monetarias (respetan moneda y "ocultar saldos") y filas de movimiento. */
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { txDeltaFor } from '../domain/finance';
import { CURRENCIES, formatMoney } from '../domain/money';
import type { Transaction } from '../domain/types';
import { IconBadge, Press, Txt } from './kit';
import { useStore } from './store';
import { C, F } from './theme';

export function useMoney() {
  const { currency, hide_balances } = useStore().data.settings;
  const symbol = CURRENCIES[currency]?.symbol ?? currency;
  return {
    symbol,
    fmt: (cents: number, signed = false) => (hide_balances ? `•••• ${symbol}` : formatMoney(cents, currency, signed)),
  };
}

export function Money({ cents, size = 16, weight = 'semi', color = C.text, signed, fit }: {
  cents: number; size?: number; weight?: keyof typeof F; color?: string; signed?: boolean; fit?: boolean;
}) {
  const { fmt } = useMoney();
  const text = fmt(cents, signed);
  // Encoge las cifras largas para que quepan en pantallas estrechas.
  const s = fit ? Math.round(size * Math.min(1, 13 / text.length)) : size;
  return <Txt size={s} weight={weight} color={color} lines={1} style={{ fontVariant: ['tabular-nums'] }}>{text}</Txt>;
}

export function TxRow({ tx, accountId }: { tx: Transaction; accountId?: number }) {
  const { data } = useStore();
  const cat = data.categories.find((c) => c.id === tx.category_id);
  const acc = (id: number | null) => data.accounts.find((a) => a.id === id)?.name ?? '—';
  let cents = tx.type === 'expense' ? -tx.amount_cents : tx.amount_cents;
  let color = tx.type === 'income' ? C.green : tx.type === 'expense' ? C.red : C.text;
  if (tx.type === 'transfer' && accountId != null) {
    cents = txDeltaFor(tx, accountId);
    color = cents > 0 ? C.green : C.red;
  }
  const sub = tx.type === 'transfer' ? `${acc(tx.account_id)} → ${acc(tx.to_account_id)}` : `${cat?.name ?? ''} · ${acc(tx.account_id)}`;
  return (
    <Press onPress={() => router.push(`/transaction/${tx.id}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <IconBadge icon={cat?.icon ?? 'swap-horizontal'} color={cat?.color ?? '#9CA3AF'} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt weight="medium" lines={1}>{tx.concept}</Txt>
        <Txt size={12} color={C.dim} lines={1}>{sub} · {tx.time}</Txt>
      </View>
      <Money cents={cents} color={color} size={15} signed={tx.type !== 'transfer' || accountId != null} />
    </Press>
  );
}
