import { router, useFocusEffect } from 'expo-router';
import { TopTabs } from 'expo-router/js-top-tabs';
import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconBadge, Press, Sheet, Txt, useAccent } from '../../src/ui/kit';
import { press as sfxPress } from '../../src/ui/sfx';
import { useStore } from '../../src/ui/store';
import { useLocked } from '../../src/ui/lockState';
import { SmokeBg } from '../../src/ui/smoke';
import { useSwipeEnabled } from '../../src/ui/swipe';
import { C } from '../../src/ui/theme';

const TABS: Record<string, { label: string; icon: string; on: string }> = {
  index: { label: 'Home', icon: 'home-variant-outline', on: 'home-variant' },
  accounts: { label: 'Accounts', icon: 'wallet-outline', on: 'wallet' },
  activity: { label: 'Activity', icon: 'swap-vertical', on: 'swap-vertical-bold' },
  savings: { label: 'Savings', icon: 'piggy-bank-outline', on: 'piggy-bank' },
  plans: { label: 'Plans', icon: 'clipboard-text-outline', on: 'clipboard-text' },
  analytics: { label: 'Analytics', icon: 'chart-box-outline', on: 'chart-box' },
};

const ACTIONS = [
  { type: 'income', label: 'Ingreso', detail: 'Dinero que entra', icon: 'arrow-bottom-left', color: C.green },
  { type: 'expense', label: 'Gasto', detail: 'Dinero que sale', icon: 'arrow-top-right', color: C.red },
  { type: 'transfer', label: 'Transferencia', detail: 'Entre tus cuentas', icon: 'swap-horizontal', color: '#3DA5FF' },
];

function TabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { glow } = useStore().data.settings;
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={{ position: 'absolute', right: 18, bottom: 64 + insets.bottom + 14 }}>
        <Press onPress={() => setOpen(true)} label="Nuevo movimiento"
          style={{
            width: 58, height: 58, borderRadius: 20, backgroundColor: accent, alignItems: 'center', justifyContent: 'center',
            borderWidth: 1, borderColor: '#FFFFFF2A',
            ...(glow ? { boxShadow: `0px 4px 22px ${accent}AA` } : null),
          }}>
          <Icon name="plus" size={32} />
        </Press>
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: '#0C0C10', borderTopWidth: 1, borderTopColor: C.border, paddingBottom: insets.bottom, paddingTop: 7 }}>
        {state.routes.map((route: any, i: number) => {
          const t = TABS[route.name];
          if (!t) return null;
          const focused = state.index === i;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={t.label}
              onPress={() => {
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) { sfxPress('nav'); navigation.navigate(route.name); }
              }}
              style={{ flex: 1, alignItems: 'center', gap: 3, height: 57 }}>
              <View style={{ paddingHorizontal: 11, paddingVertical: 4, borderRadius: 14, backgroundColor: focused ? accent + '24' : 'transparent' }}>
                <Icon name={focused ? t.on : t.icon} size={23} color={focused ? accent : C.faint} />
              </View>
              <Txt size={10} weight={focused ? 'semi' : 'regular'} color={focused ? C.text : C.faint} lines={1}>{t.label}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Nuevo movimiento">
        {ACTIONS.map((a) => (
          <Press key={a.type} onPress={() => { setOpen(false); router.push(`/transaction/form?type=${a.type}`); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 13, borderRadius: 18, backgroundColor: C.surface2 }}>
            <IconBadge icon={a.icon} color={a.color} size={46} />
            <View style={{ flex: 1 }}>
              <Txt weight="semi">{a.label}</Txt>
              <Txt size={12} color={C.dim}>{a.detail}</Txt>
            </View>
            <Icon name="chevron-right" color={C.faint} />
          </Press>
        ))}
      </Sheet>
    </View>
  );
}

export default function TabsLayout() {
  const swipe = useSwipeEnabled();
  const locked = useLocked();
  const lockOn = useStore().data.settings.biometric_lock;
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return (
    // El orden de las pantallas es el de la barra: deslizar a la izquierda avanza.
    <View style={{ flex: 1 }}>
    {/* Un solo fondo para las seis pestañas: se queda quieto en su sitio al deslizar. */}
    <SmokeBg active={focused} />
    <TopTabs style={{ backgroundColor: 'transparent' }} tabBarPosition="bottom" tabBar={(p: any) => <TabBar {...p} />}
      screenOptions={{ swipeEnabled: swipe && !(locked && lockOn), lazy: false, sceneStyle: { backgroundColor: 'transparent' } }}>
      <TopTabs.Screen name="index" />
      <TopTabs.Screen name="accounts" />
      <TopTabs.Screen name="activity" />
      <TopTabs.Screen name="savings" />
      <TopTabs.Screen name="plans" />
      <TopTabs.Screen name="analytics" />
    </TopTabs>
    </View>
  );
}
