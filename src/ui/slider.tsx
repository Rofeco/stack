/** Control deslizante sencillo (sin librerías nativas). Accesible con los gestos de TalkBack. */
import React, { useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { ownsHorizontalDrag } from './swipe';
import { useAccent } from './kit';
import { C } from './theme';

export function Slider({ value, onChange, onCommit, label, step = 5 }: {
  value: number; onChange: (v: number) => void; onCommit: (v: number) => void; label: string; step?: number;
}) {
  const accent = useAccent();
  const [width, setWidth] = useState(1);
  const live = useRef({ width: 1, startX: 0, value, onChange, onCommit }).current;
  live.width = width;
  live.onChange = onChange;
  live.onCommit = onCommit;
  live.value = value;
  const at = (x: number) => Math.round(Math.max(0, Math.min(1, x / live.width)) * 100 / step) * step;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        live.startX = e.nativeEvent.locationX;
        live.onChange(at(live.startX));
      },
      onPanResponderMove: (_e, g) => live.onChange(at(live.startX + g.dx)),
      onPanResponderRelease: (_e, g) => live.onCommit(at(live.startX + g.dx)),
      onPanResponderTerminate: () => live.onCommit(live.value),
    }),
  ).current;
  return (
    <View {...ownsHorizontalDrag} {...pan.panHandlers} onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))}
      accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const v = Math.max(0, Math.min(100, value + (e.nativeEvent.actionName === 'increment' ? step : -step)));
        onChange(v);
        onCommit(v);
      }}
      style={{ height: 44, justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: C.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${value}%`, height: 8, backgroundColor: accent }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: `${value}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 3, borderColor: accent }} />
    </View>
  );
}
