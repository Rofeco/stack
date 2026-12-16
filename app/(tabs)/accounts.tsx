import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { ACCOUNT_TYPES } from '../../src/ui/options';
import * as F from '../../src/domain/finance';
import type { Account } from '../../src/domain/types';
import { Button, Card, Empty, IconBadge, IconButton, Section, TabScreen, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function Accounts() {
  const { data } = useStore();
  const [showArchived, setShowArchived] = useState(false);
  const balances = F.accountBalances(data);
  const reserved = F.reservedByAccount(data);
  const active = data.accounts.filter((a) => !a.archived);
  const archived = data.accounts.filter((a) => a.archived);

  const row = (a: Account) => {
    const res = reserved.get(a.id) ?? 0;
    const bal = balances.get(a.id) ?? 0;
    return (
      <Card key={a.id} onPress={() => router.push(`/account/${a.id}`)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 13, borderLeftWidth: 3, borderLeftColor: a.color, opacity: a.archived ? 0.6 : 1 }}>
        <IconBadge icon={a.icon} color={a.color} size={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt weight="semi" lines={1}>{a.name}</Txt>
          <Txt size={12} color={C.dim}>{ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Money cents={bal} size={17} color={bal < 0 ? C.red : C.text} />
          {res > 0 && <View style={{ flexDirection: 'row', gap: 4 }}><Txt size={11} color={C.faint}>reservado</Txt><Money cents={res} size={11} weight="regular" color={C.faint} /></View>}
        </View>
      </Card>
    );
  };

  return (
    <TabScreen title="Accounts" subtitle="Tus cuentas"
      right={<IconButton icon="plus" label="Crear cuenta" onPress={() => router.push('/account/form')} />}>
      {active.length === 0 ? (
        <Empty icon="wallet-outline" title="No tienes cuentas activas" text="Crea una cuenta para empezar a registrar movimientos." action="Crear cuenta" onAction={() => router.push('/account/form')} />
      ) : (
        <>
          <Card style={{ gap: 4 }}>
            <Txt size={11} color={C.dim} weight="medium" style={{ letterSpacing: 2 }}>PATRIMONIO TOTAL</Txt>
            <Money cents={F.totals(data).total} size={34} weight="bold" fit />
          </Card>
          {active.map(row)}
          {active.length > 1 && <Button label="Transferir entre cuentas" icon="swap-horizontal" variant="ghost" onPress={() => router.push('/transaction/form?type=transfer')} />}
        </>
      )}
      {archived.length > 0 && (
        <>
          <Section title={`Archivadas (${archived.length})`} action={showArchived ? 'Ocultar' : 'Mostrar'} onAction={() => setShowArchived(!showArchived)} />
          {showArchived && archived.map(row)}
        </>
      )}
    </TabScreen>
  );
}
