import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { deleteGoal } from '../../src/data/repo';
import { diffDays, formatDate } from '../../src/domain/dates';
import * as F from '../../src/domain/finance';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, goBack, IconBadge, IconButton, Missing, Page, Progress, Section, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { useStore } from '../../src/ui/store';
import { C } from '../../src/ui/theme';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, today, mutate } = useStore();
  const dialog = useDialog();
  const g = data.goals.find((x) => x.id === Number(id));
  if (!g) return <Missing what="Este objetivo" />;

  const p = F.goalProgress(data, g.id);
  const history = data.contributions.filter((c) => c.goal_id === g.id);
  const remaining = Math.max(0, p.target - p.saved);
  const days = g.deadline ? diffDays(today, g.deadline) : null;

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar objetivo', confirmLabel: 'Eliminar', destructive: true,
      message: `Se eliminará «${g.name}» y su historial de aportaciones. El dinero reservado volverá a estar disponible en tus cuentas.`,
    });
    if (ok && (await mutate((db) => deleteGoal(db, g.id)))) goBack();
  };

  return (
    <Page title={g.name} right={<IconButton icon="pencil-outline" label="Editar objetivo" onPress={() => router.push(`/goal/form?id=${g.id}`)} />}>
      <Card style={{ gap: 16, borderColor: g.color + '66' }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <IconBadge icon={g.icon} color={g.color} size={64} />
          <Money cents={p.saved} size={38} weight="bold" fit />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Txt color={C.dim}>de</Txt>
            <Money cents={p.target} weight="regular" color={C.dim} size={15} />
          </View>
        </View>
        <Progress ratio={p.saved / p.target} color={g.color} height={12} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt weight="semi" color={g.color}>{p.percent} % completado</Txt>
          {remaining > 0 ? (
            <View style={{ flexDirection: 'row', gap: 5 }}><Txt size={13} color={C.dim}>faltan</Txt><Money cents={remaining} size={13} /></View>
          ) : (
            <Txt weight="semi" color={C.green}>¡Conseguido!</Txt>
          )}
        </View>
        {g.deadline && (
          <Txt size={13} color={days! < 0 && remaining > 0 ? C.amber : C.dim}>
            Fecha límite: {formatDate(g.deadline)}{remaining > 0 ? (days! < 0 ? ' · vencida' : days === 0 ? ' · es hoy' : ` · ${days === 1 ? 'queda 1 día' : `quedan ${days} días`}`) : ''}
          </Txt>
        )}
        {!!g.description && <Txt size={14} color={C.dim} style={{ lineHeight: 20 }}>{g.description}</Txt>}
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button label="Añadir" icon="plus" onPress={() => router.push(`/goal/move?id=${g.id}&mode=add`)} /></View>
        <View style={{ flex: 1 }}><Button label="Retirar" icon="minus" variant="ghost" disabled={p.saved <= 0} onPress={() => router.push(`/goal/move?id=${g.id}&mode=withdraw`)} /></View>
      </View>
      <Section title="Historial de aportaciones" />
      <Card style={{ gap: 16 }}>
        {history.length === 0 && <Txt size={13} color={C.dim}>Todavía no has reservado dinero para este objetivo.</Txt>}
        {history.map((c) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge icon={c.amount_cents > 0 ? 'plus' : 'minus'} color={c.amount_cents > 0 ? C.green : C.red} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt size={14} weight="medium" lines={2}>{c.note || (c.amount_cents > 0 ? 'Aportación' : 'Retirada')}</Txt>
              <Txt size={12} color={C.dim}>{formatDate(c.date)} · {data.accounts.find((a) => a.id === c.account_id)?.name}</Txt>
            </View>
            <Money cents={c.amount_cents} signed size={14} color={c.amount_cents > 0 ? C.green : C.red} />
          </View>
        ))}
      </Card>
      <Button label="Eliminar objetivo" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />
    </Page>
  );
}
