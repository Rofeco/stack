import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Animated, LayoutAnimation, PanResponder, View } from 'react-native';
import { reorderAccounts, saveSetting } from '../../src/data/repo';
import * as F from '../../src/domain/finance';
import type { Account, AccountsSort } from '../../src/domain/types';
import { Button, Card, Empty, Icon, IconBadge, IconButton, Section, Segmented, TabScreen, Txt } from '../../src/ui/kit';
import { Money } from '../../src/ui/money';
import { ACCOUNT_TYPES } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { setDragging } from '../../src/ui/swipe';
import { C } from '../../src/ui/theme';

const GAP = 12;
const SORTS: { value: AccountsSort; label: string }[] = [
  { value: 'balance_desc', label: 'Mayor saldo' },
  { value: 'balance_asc', label: 'Menor saldo' },
  { value: 'custom', label: 'Personalizado' },
];

export default function Accounts() {
  const { data, mutate } = useStore();
  const [showArchived, setShowArchived] = useState(false);
  const sort = data.settings.accounts_sort;
  const balances = F.accountBalances(data);
  const reserved = F.reservedByAccount(data);
  const active = F.sortAccounts(data.accounts.filter((a) => !a.archived), balances, sort);
  const archived = F.sortAccounts(data.accounts.filter((a) => a.archived), balances, sort);

  // Arrastre: `order` solo existe mientras dura el gesto (y hasta que se guarda).
  const [order, setOrder] = useState<number[] | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const heights = useRef(new Map<number, number>()).current;
  const drag = useRef({ id: null as number | null, order: [] as number[], startTop: 0, original: [] as number[] }).current;

  const top = (i: number, ids: number[]) => ids.slice(0, i).reduce((y, id) => y + (heights.get(id) ?? 80) + GAP, 0);

  const finish = async () => {
    if (drag.id === null) return;
    const ids = drag.order;
    const changed = ids.some((id, i) => id !== drag.original[i]);
    drag.id = null;
    setDragId(null);
    dy.setValue(0);
    setDragging(false);
    if (changed) await mutate((db) => reorderAccounts(db, ids));
    setOrder(null);
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => drag.id !== null,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        if (drag.id === null) return;
        const cur = drag.order.indexOf(drag.id);
        const h = heights.get(drag.id) ?? 80;
        const center = drag.startTop + g.dy + h / 2;
        let target = cur;
        for (let i = 0; i < drag.order.length; i++) {
          const t = top(i, drag.order);
          if (center >= t && center < t + (heights.get(drag.order[i]) ?? 80) + GAP) { target = i; break; }
        }
        if (center < 0) target = 0;
        if (target !== cur) {
          drag.order = F.moveItem(drag.order, cur, target);
          LayoutAnimation.configureNext(LayoutAnimation.create(140, 'easeInEaseOut', 'opacity'));
          setOrder(drag.order);
        }
        dy.setValue(drag.startTop + g.dy - top(drag.order.indexOf(drag.id), drag.order));
      },
      onPanResponderRelease: () => { finish(); },
      onPanResponderTerminate: () => { finish(); },
    }),
  ).current;

  const startDrag = (id: number) => {
    if (sort !== 'custom' || active.length < 2 || drag.id !== null) return;
    const ids = active.map((a) => a.id);
    drag.id = id;
    drag.order = ids;
    drag.original = ids;
    drag.startTop = top(ids.indexOf(id), ids);
    dy.setValue(0);
    setDragging(true);
    setOrder(ids);
    setDragId(id);
  };

  const move = (id: number, step: -1 | 1) => {
    const ids = active.map((a) => a.id);
    const i = ids.indexOf(id);
    if (i + step < 0 || i + step >= ids.length) return;
    mutate((db) => reorderAccounts(db, F.moveItem(ids, i, i + step)));
  };

  const row = (a: Account, canDrag: boolean) => {
    const res = reserved.get(a.id) ?? 0;
    const bal = balances.get(a.id) ?? 0;
    const lifted = dragId === a.id;
    return (
      <Animated.View key={a.id} onLayout={(e) => heights.set(a.id, e.nativeEvent.layout.height)}
        accessibilityActions={canDrag ? [{ name: 'decrement', label: 'Subir' }, { name: 'increment', label: 'Bajar' }] : undefined}
        onAccessibilityAction={(e) => move(a.id, e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
        style={[{ marginBottom: GAP, zIndex: lifted ? 10 : 0 },
          lifted && { transform: [{ translateY: dy }, { scale: 1.025 }], opacity: 0.96, boxShadow: '0px 10px 26px #000A' }]}>
        <Card onPress={() => router.push(`/account/${a.id}`)} onLongPress={canDrag ? () => startDrag(a.id) : undefined}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 13, borderLeftWidth: 3, borderLeftColor: a.color, opacity: a.archived ? 0.6 : 1, borderColor: lifted ? a.color : C.border }}>
          <IconBadge icon={a.icon} color={a.color} size={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt weight="semi" lines={1}>{a.name}</Txt>
            <Txt size={12} color={C.dim}>{ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}</Txt>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Money cents={bal} size={17} color={bal < 0 ? C.red : C.text} />
            {res > 0 && <View style={{ flexDirection: 'row', gap: 4 }}><Txt size={11} color={C.faint}>reservado</Txt><Money cents={res} size={11} weight="regular" color={C.faint} /></View>}
          </View>
          {canDrag && <Icon name="drag-horizontal-variant" size={22} color={C.faint} />}
        </Card>
      </Animated.View>
    );
  };

  const shown = order ? order.map((id) => data.accounts.find((a) => a.id === id)!).filter(Boolean) : active;
  const canDrag = sort === 'custom' && active.length > 1;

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
          {active.length > 1 && (
            <View style={{ gap: 6 }}>
              <Segmented value={sort} options={SORTS} onChange={(v) => { mutate((db) => saveSetting(db, 'accounts_sort', v)); }} />
              {canDrag && <Txt size={12} color={C.faint}>Mantén pulsada una cuenta y arrástrala hacia arriba o hacia abajo.</Txt>}
            </View>
          )}
          <View {...pan.panHandlers} style={{ marginBottom: -GAP }}>
            {shown.map((a) => row(a, canDrag))}
          </View>
          {active.length > 1 && <Button label="Transferir entre cuentas" icon="swap-horizontal" variant="ghost" onPress={() => router.push('/transaction/form?type=transfer')} />}
        </>
      )}
      {archived.length > 0 && (
        <>
          <Section title={`Archivadas (${archived.length})`} action={showArchived ? 'Ocultar' : 'Mostrar'} onAction={() => setShowArchived(!showArchived)} />
          {showArchived && archived.map((a) => row(a, false))}
        </>
      )}
    </TabScreen>
  );
}
