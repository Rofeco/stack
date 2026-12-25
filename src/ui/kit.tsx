/** Componentes base reutilizables. */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleProp, Text, TextInput,
  TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocked } from './lockState';
import { Sfx, kindFor, press as sfxPress } from './sfx';
import { SmokeBg } from './smoke';
import { useDragging } from './swipe';
import { C, F, SWATCHES } from './theme';

export const AccentCtx = createContext('#8B3DFF');
export const useAccent = () => useContext(AccentCtx);

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color = C.text }: { name: string; size?: number; color?: string }) {
  const safe = name in MaterialCommunityIcons.glyphMap ? name : 'circle-outline';
  return <MaterialCommunityIcons name={safe as IconName} size={size} color={color} />;
}

export function Txt({
  children, size = 15, weight = 'regular', color = C.text, center, style, lines,
}: {
  children: React.ReactNode; size?: number; weight?: keyof typeof F; color?: string;
  center?: boolean; style?: StyleProp<TextStyle>; lines?: number;
}) {
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: F[weight], fontSize: size, color }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style, onPress, onLongPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void }) {
  const base: StyleProp<ViewStyle> = [{ backgroundColor: C.surface, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <Press onPress={onPress} onLongPress={onLongPress} style={base}>{children}</Press>;
}

/** Pulsable con una ligera animación de escala. */
export function Press({ children, onPress, onLongPress, style, disabled, label, sound }: {
  children: React.ReactNode; onPress: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean; label?: string;
  /** Sonido al pulsar. Por defecto, un toque suave; `false` para ninguno. */
  sound?: Sfx | false;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 4 }).start();
  return (
    <Pressable onPress={() => { if (sound !== false) sfxPress(sound ?? 'tap'); onPress(); }} onLongPress={onLongPress} delayLongPress={320} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      onPressIn={() => to(0.975)} onPressOut={() => to(1)}>
      <Animated.View style={[style, { transform: [{ scale }], opacity: disabled ? 0.45 : 1 }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ label, onPress, variant = 'solid', color, icon, disabled }: {
  label: string; onPress: () => void; variant?: 'solid' | 'ghost'; color?: string; icon?: string; disabled?: boolean;
}) {
  const accent = useAccent();
  const solid = variant === 'solid';
  const fg = solid ? '#fff' : color ?? C.text;
  return (
    <Press onPress={onPress} disabled={disabled} sound={kindFor(label)}
      style={{
        minHeight: 52, borderRadius: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
        backgroundColor: solid ? color ?? accent : C.surface2, borderWidth: 1, borderColor: solid ? '#FFFFFF1F' : C.border,
      }}>
      {icon && <Icon name={icon} size={20} color={fg} />}
      <Txt weight="semi" color={fg}>{label}</Txt>
    </Press>
  );
}

/** Pantalla secundaria con cabecera y botón de volver. */
export function Page({ title, children, right, footer }: { title: string; children: React.ReactNode; right?: React.ReactNode; footer?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <SmokeBg active={focused} />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 14, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="arrow-left" label="Volver" onPress={goBack} />
        <Txt size={20} weight="bold" style={{ flex: 1 }} lines={1}>{title}</Txt>
        {right}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 18, paddingTop: 8, gap: 16, paddingBottom: insets.bottom + 40, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        {children}
      </ScrollView>
      {footer && (
        <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: insets.bottom + 12, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Pantalla de pestaña, con título grande. */
export function TabScreen({ title, subtitle, children, right, logo }: {
  title: string; subtitle?: string; logo?: boolean; children: React.ReactNode; right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const dragging = useDragging();
  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" scrollEnabled={!dragging}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 110, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {logo && <Image source={require('../../assets/logo.png')} style={{ width: 48, height: 48, borderRadius: 15 }} accessibilityLabel="Logo de Buck Me" />}
        <View style={{ flex: 1 }}>
          {subtitle && <Txt size={12} color={C.faint} weight="medium" style={{ letterSpacing: 2 }}>{subtitle.toUpperCase()}</Txt>}
          <Txt size={30} weight="bold">{title}</Txt>
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

export function IconButton({ icon, onPress, label, color = C.text }: { icon: string; onPress: () => void; label: string; color?: string }) {
  return (
    <Press onPress={onPress} label={label}
      style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={22} color={color} />
    </Press>
  );
}

export function IconBadge({ icon, color, size = 42 }: { icon: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: color + '22', borderWidth: 1, borderColor: color + '44', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.52} color={color} />
    </View>
  );
}

export function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const accent = useAccent();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
      <Txt size={17} weight="semi">{title}</Txt>
      {action && onAction && (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
          <Txt size={13} weight="medium" color={accent}>{action}</Txt>
        </Pressable>
      )}
    </View>
  );
}

export function Empty({ icon, title, text, action, onAction }: {
  icon: string; title: string; text: string; action?: string; onAction?: () => void;
}) {
  const accent = useAccent();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
      <IconBadge icon={icon} color={accent} size={54} />
      <Txt size={17} weight="semi" center>{title}</Txt>
      <Txt size={13} color={C.dim} center style={{ lineHeight: 19, maxWidth: 280 }}>{text}</Txt>
      {action && onAction && <View style={{ marginTop: 6, alignSelf: 'stretch' }}><Button label={action} onPress={onAction} /></View>}
    </Card>
  );
}

export function Progress({ ratio, color, height = 8 }: { ratio: number; color: string; height?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const target = Math.max(0, Math.min(1, ratio));
  useEffect(() => {
    Animated.timing(v, { toValue: target, duration: 500, useNativeDriver: false }).start();
  }, [target, v]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: C.surface2, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: height, backgroundColor: color, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

/* ───────── Formularios ───────── */

export function Label({ children }: { children: React.ReactNode }) {
  return <Txt size={12} weight="medium" color={C.dim} style={{ letterSpacing: 1.2, marginBottom: 7 }}>{String(children).toUpperCase()}</Txt>;
}

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  const accent = useAccent();
  const [focus, setFocus] = useState(false);
  return (
    <View>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={C.faint} selectionColor={accent} {...props}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{
          backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: focus ? accent : C.border,
          color: C.text, fontFamily: F.regular, fontSize: 16, paddingHorizontal: 16, paddingVertical: 14,
          ...(props.multiline ? { minHeight: 96, textAlignVertical: 'top' as const } : null),
        }} />
    </View>
  );
}

export function AmountField({ label = 'Importe', value, onChange, symbol, color = C.text, signed }: {
  label?: string; value: string; onChange: (v: string) => void; symbol: string; color?: string; signed?: boolean;
}) {
  const accent = useAccent();
  return (
    <View>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border, paddingHorizontal: 18 }}>
        <TextInput value={value} onChangeText={onChange} placeholder="0,00" placeholderTextColor={C.faint} selectionColor={accent}
          keyboardType={signed ? 'numeric' : 'decimal-pad'} maxLength={16} accessibilityLabel={label}
          style={{ flex: 1, minWidth: 0, color, fontFamily: F.bold, fontSize: 36, paddingVertical: 14 }} />
        <Txt size={22} weight="medium" color={C.dim}>{symbol}</Txt>
      </View>
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const locked = useLocked();
  return (
    <Modal visible={visible && !locked} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000B' }} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={{ backgroundColor: C.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: C.border, maxHeight: '82%', paddingBottom: insets.bottom + 14 }}>
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 4, backgroundColor: C.border, marginTop: 10 }} />
          <Txt size={18} weight="bold" style={{ padding: 18, paddingBottom: 10 }}>{title}</Txt>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 14, gap: 6, paddingBottom: 6 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface Option<T> { value: T; label: string; icon?: string; color?: string; detail?: string }

export function Select<T extends string | number>({ label, value, options, onChange, placeholder = 'Seleccionar' }: {
  label: string; value: T | null; options: Option<T>[]; onChange: (v: T) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const accent = useAccent();
  const cur = options.find((o) => o.value === value);
  return (
    <View>
      <Label>{label}</Label>
      <Press onPress={() => setOpen(true)} label={label}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, minHeight: 54 }}>
        {cur?.icon && <IconBadge icon={cur.icon} color={cur.color ?? accent} size={34} />}
        <Txt color={cur ? C.text : C.faint} style={{ flex: 1 }} lines={1}>{cur?.label ?? placeholder}</Txt>
        <Icon name="chevron-down" color={C.dim} />
      </Press>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        {options.map((o) => (
          <Press key={String(o.value)} onPress={() => { onChange(o.value); setOpen(false); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderRadius: 16, backgroundColor: o.value === value ? accent + '1E' : 'transparent' }}>
            {o.icon && <IconBadge icon={o.icon} color={o.color ?? accent} size={38} />}
            <View style={{ flex: 1 }}>
              <Txt weight="medium">{o.label}</Txt>
              {o.detail && <Txt size={12} color={C.dim}>{o.detail}</Txt>}
            </View>
            {o.value === value && <Icon name="check" color={accent} />}
          </Press>
        ))}
        {options.length === 0 && <Txt color={C.dim} center style={{ padding: 20 }}>No hay opciones disponibles.</Txt>}
      </Sheet>
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const accent = useAccent();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.surface, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: C.border }}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => { sfxPress('tap'); onChange(o.value); }} accessibilityRole="button" accessibilityState={{ selected: o.value === value }}
          style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: o.value === value ? accent : 'transparent' }}>
          <Txt size={13} weight="semi" color={o.value === value ? '#fff' : C.dim} lines={1}>{o.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <View>
      <Label>Color</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SWATCHES.map((c) => (
          <Pressable key={c} onPress={() => onChange(c)} accessibilityLabel={`Color ${c}`}
            style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c === value ? '#fff' : 'transparent' }}>
            {c === value && <Icon name="check" size={20} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function IconPicker({ value, onChange, icons, color }: { value: string; onChange: (v: string) => void; icons: string[]; color: string }) {
  return (
    <View>
      <Label>Icono</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {icons.map((i) => (
          <Pressable key={i} onPress={() => onChange(i)} accessibilityLabel={`Icono ${i}`}
            style={{ width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: i === value ? color + '30' : C.surface, borderWidth: 1, borderColor: i === value ? color : C.border }}>
            <Icon name={i} size={23} color={i === value ? color : C.dim} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Missing({ what }: { what: string }) {
  return (
    <Page title="No encontrado">
      <Empty icon="magnify-close" title={`${what} no existe`} text="Puede que se haya eliminado." action="Volver" onAction={goBack} />
    </Page>
  );
}
