import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { deleteTransaction } from '../../src/data/repo';
import { formatDate } from '../../src/domain/dates';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, goBack, IconBadge, Missing, Page, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

const LABEL = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' };

export default function TransactionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const t = data.transactions.find((x) => x.id === Number(id));
  if (!t) return <Missing what="Este movimiento" />;
  const cat = data.categories.find((c) => c.id === t.category_id);
  const acc = (a: number | null) => data.accounts.find((x) => x.id === a)?.name ?? '—';

  const rows: [string, string][] = [
    ['Tipo', LABEL[t.type]],
    ...(cat ? [['Categoría', cat.name] as [string, string]] : []),
    ...(t.type === 'transfer'
      ? ([['Desde', acc(t.account_id)], ['Hacia', acc(t.to_account_id)]] as [string, string][])
      : ([['Cuenta', acc(t.account_id)]] as [string, string][])),
    ['Fecha', formatDate(t.date)],
    ['Hora', t.time],
    ...(t.occurrence_date ? [['Vencimiento programado', formatDate(t.occurrence_date)] as [string, string]] : []),
  ];

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar movimiento', confirmLabel: 'Eliminar', destructive: true,
      message: `Se eliminará «${t.concept}» y se recalcularán saldos, presupuestos y estadísticas.${t.scheduled_id != null ? ' El vencimiento programado del que viene no volverá a quedar pendiente.' : ''}`,
    });
    if (ok && (await mutate((db) => deleteTransaction(db, t.id)))) goBack();
  };

  return (
    <Page title="Detalle">
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 14 }}>
        <IconBadge icon={cat?.icon ?? 'swap-horizontal'} color={cat?.color ?? '#9CA3AF'} size={66} />
        <Txt size={19} weight="semi" center>{t.concept}</Txt>
        <Money cents={t.type === 'expense' ? -t.amount_cents : t.amount_cents} signed={t.type !== 'transfer'} size={42} weight="bold" fit
          color={t.type === 'income' ? C.green : t.type === 'expense' ? C.red : C.text} />
      </View>
      <Card style={{ gap: 15 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <Txt color={C.dim}>{k}</Txt>
            <Txt weight="medium" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</Txt>
          </View>
        ))}
      </Card>
      {!!t.description && (
        <Card style={{ gap: 8 }}>
          <Txt color={C.dim} size={13}>Descripción</Txt>
          <Txt style={{ lineHeight: 21 }}>{t.description}</Txt>
        </Card>
      )}
      <Button label="Editar" icon="pencil-outline" onPress={() => router.push(`/transaction/form?id=${t.id}`)} />
      <Button label="Eliminar" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />
    </Page>
  );
}
