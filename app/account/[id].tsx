import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { setAccountArchived } from '../../src/data/repo';
import { formatDate, formatDay } from '../../src/domain/dates';
import * as F from '../../src/domain/finance';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, Empty, IconBadge, IconButton, Missing, Page, Section, Txt } from '../../src/ui/kit';
import { Money, TxRow } from '../../src/ui/money';
import { ACCOUNT_TYPES } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function AccountDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const a = data.accounts.find((x) => x.id === Number(id));
  if (!a) return <Missing what="Esta cuenta" />;

  const balance = F.accountBalances(data).get(a.id) ?? 0;
  const reserved = F.reservedByAccount(data).get(a.id) ?? 0;
  const txs = F.sortedTransactions(data.transactions.filter((t) => t.account_id === a.id || t.to_account_id === a.id));
  const days = [...new Set(txs.map((t) => t.date))];

  const toggleArchive = async () => {
    if (!a.archived) {
      const ok = await dialog.confirm({
        title: 'Archivar cuenta', confirmLabel: 'Archivar',
        message: `«${a.name}» dejará de aparecer al registrar movimientos. Su historial se conserva íntegro y podrás desarchivarla cuando quieras.`,
      });
      if (!ok) return;
    }
    await mutate((db) => setAccountArchived(db, a.id, !a.archived));
  };

  return (
    <Page title={a.name} right={<IconButton icon="pencil-outline" label="Editar cuenta" onPress={() => router.push(`/account/form?id=${a.id}`)} />}>
      <Card style={{ gap: 14, borderColor: a.color + '66' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconBadge icon={a.icon} color={a.color} size={48} />
          <View style={{ flex: 1 }}>
            <Txt weight="medium">{ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}{a.archived ? ' · Archivada' : ''}</Txt>
            <Txt size={12} color={C.dim}>Creada el {formatDate(a.created_at)}</Txt>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <Txt size={11} color={C.dim} weight="medium" style={{ letterSpacing: 2 }}>SALDO ACTUAL</Txt>
          <Money cents={balance} size={38} weight="bold" color={balance < 0 ? C.red : C.text} fit />
        </View>
        {[['Saldo inicial', a.initial_cents], ['Reservado en objetivos', reserved], ['Disponible', balance - reserved]].map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt size={13} color={C.dim}>{k}</Txt>
            <Money cents={v as number} size={14} weight="medium" />
          </View>
        ))}
      </Card>
      {!a.archived && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Movimiento" icon="plus" onPress={() => router.push(`/transaction/form?account=${a.id}`)} /></View>
          <View style={{ flex: 1 }}><Button label="Transferir" icon="swap-horizontal" variant="ghost" onPress={() => router.push(`/transaction/form?type=transfer&account=${a.id}`)} /></View>
        </View>
      )}
      <Section title="Movimientos" />
      {days.length === 0 && <Empty icon="receipt" title="Sin movimientos" text="Esta cuenta todavía no tiene movimientos." />}
      {days.map((d) => (
        <View key={d} style={{ gap: 8 }}>
          <Txt size={12} weight="medium" color={C.faint} style={{ marginLeft: 4 }}>{formatDay(d, today)}</Txt>
          <Card style={{ paddingVertical: 4 }}>
            {txs.filter((t) => t.date === d).map((t) => <TxRow key={t.id} tx={t} accountId={a.id} />)}
          </Card>
        </View>
      ))}
      <Button label={a.archived ? 'Desarchivar cuenta' : 'Archivar cuenta'} icon={a.archived ? 'archive-arrow-up-outline' : 'archive-outline'} variant="ghost" onPress={toggleArchive} />
    </Page>
  );
}
