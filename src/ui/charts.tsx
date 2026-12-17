/** Gráficos nativos con react-native-svg. */
import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { formatShort } from '../domain/dates';
import { Txt, useAccent } from './kit';
import { Money, useMoney } from './money';
import { ownsHorizontalDrag } from './swipe';
import { C } from './theme';

function useWidth() {
  const [w, setW] = useState(0);
  return [w, (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)] as const;
}

/** Línea con área. Arrastra el dedo para ver el valor de cada día. */
export function AreaChart({ points, height = 150, color, glow = true }: {
  points: { date: string; value: number }[]; height?: number; color?: string; glow?: boolean;
}) {
  const accent = useAccent();
  const c = color ?? accent;
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const { fmt } = useMoney();
  if (points.length === 0) return null;

  const pts = points.length === 1 ? [points[0], points[0]] : points;
  const min = Math.min(...pts.map((p) => p.value));
  const max = Math.max(...pts.map((p) => p.value));
  const span = max - min || 1;
  const pad = 10;
  const x = (i: number) => (i / (pts.length - 1)) * w;
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / span) * (height - 2 * pad));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const i = sel != null ? Math.min(sel, pts.length - 1) : pts.length - 1;
  const touch = (px: number) => w > 0 && setSel(Math.max(0, Math.min(pts.length - 1, Math.round((px / w) * (pts.length - 1)))));
  const id = `g${c.replace('#', '')}`;

  return (
    <View>
      <View onLayout={onLayout} style={{ height }} {...ownsHorizontalDrag}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => touch(e.nativeEvent.locationX)}
        onResponderMove={(e) => touch(e.nativeEvent.locationX)}
        onResponderRelease={() => setSel(null)} onResponderTerminate={() => setSel(null)}>
        {w > 0 && (
          <Svg width={w} height={height} pointerEvents="none">
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c} stopOpacity={0.35} />
                <Stop offset="1" stopColor={c} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${line} L${w} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
            {glow && <Path d={line} stroke={c} strokeOpacity={0.18} strokeWidth={8} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
            <Path d={line} stroke={c} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {sel != null && <Line x1={x(i)} x2={x(i)} y1={0} y2={height} stroke="#FFFFFF33" strokeWidth={1} />}
            <Circle cx={Math.min(w - 5, Math.max(5, x(i)))} cy={y(pts[i].value)} r={5} fill="#fff" stroke={c} strokeWidth={3} />
          </Svg>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        {sel != null ? (
          <Txt size={12} weight="medium">{formatShort(pts[i].date)} · {fmt(pts[i].value)}</Txt>
        ) : (
          <>
            <Txt size={11} color={C.faint}>{formatShort(pts[0].date)}</Txt>
            <Txt size={11} color={C.faint}>{formatShort(pts[pts.length - 1].date)}</Txt>
          </>
        )}
      </View>
    </View>
  );
}

/** Barras agrupadas ingreso / gasto. */
export function FlowBars({ items, height = 140 }: { items: { label: string; income: number; expense: number }[]; height?: number }) {
  const max = Math.max(1, ...items.flatMap((i) => [i.income, i.expense]));
  const bar = (v: number, color: string) => (
    <View style={{ width: '38%', maxWidth: 16, height: v ? Math.max(4, (v / max) * height) : 3, borderRadius: 6, backgroundColor: v ? color : C.surface2 }} />
  );
  return (
    <View style={{ flexDirection: 'row' }}>
      {items.map((it, k) => (
        <View key={k} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
          <View style={{ height, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3 }}>
            {bar(it.income, C.green)}
            {bar(it.expense, C.red)}
          </View>
          <Txt size={11} color={C.faint}>{it.label}</Txt>
        </View>
      ))}
    </View>
  );
}

export function Donut({ slices, size = 180, centerLabel, centerCents }: {
  slices: { value: number; color: string }[]; size?: number; centerLabel: string; centerCents: number;
}) {
  const r = size / 2 - 12;
  const len = 2 * Math.PI * r;
  const total = slices.reduce((a, s) => a + s.value, 0);
  const gap = slices.length > 1 ? 3 : 0;
  let acc = 0;
  return (
    <View style={{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.surface2} strokeWidth={18} fill="none" />
          {total > 0 && slices.map((s, k) => {
            const part = (s.value / total) * len;
            const dash = Math.max(0.5, part - gap);
            const el = (
              <Circle key={k} cx={size / 2} cy={size / 2} r={r} stroke={s.color} strokeWidth={18} fill="none"
                strokeDasharray={[dash, len - dash]} strokeDashoffset={-acc} />
            );
            acc += part;
            return el;
          })}
        </G>
      </Svg>
      <Txt size={12} color={C.dim}>{centerLabel}</Txt>
      <View style={{ maxWidth: size - 60 }}><Money cents={centerCents} size={21} weight="bold" fit /></View>
    </View>
  );
}
