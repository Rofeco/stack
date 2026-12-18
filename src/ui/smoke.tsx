/**
 * Fondo de humo oscuro. Tres capas en gris que derivan despacio con transformaciones
 * en el hilo nativo. La posición sale del reloj, así que una pantalla nueva pinta el
 * humo donde ya estaba: no vuelve a empezar al navegar.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { C } from './theme';

const LAYERS = [
  { src: require('../../assets/smoke-a.png'), period: 47000, phase: 0, dx: 0.3, dy: 0.17, scale: 1.75, turn: 14 },
  { src: require('../../assets/smoke-b.png'), period: 61000, phase: 0.37, dx: -0.34, dy: 0.22, scale: 1.95, turn: -18 },
  { src: require('../../assets/smoke-c.png'), period: 37000, phase: 0.71, dx: 0.26, dy: -0.25, scale: 1.6, turn: 22 },
];
const STEPS = Array.from({ length: 25 }, (_, i) => i / 24);
const wave = (amp: number, shift: number) => STEPS.map((t) => amp * Math.sin(2 * Math.PI * (t + shift)));

function Layer({ layer, running }: { layer: (typeof LAYERS)[number]; running: boolean }) {
  const { width, height } = useWindowDimensions();
  const v = useRef(new Animated.Value((Date.now() / layer.period + layer.phase) % 1)).current;
  useEffect(() => {
    if (!running) return;
    let alive = true;
    let anim: Animated.CompositeAnimation | null = null;
    const go = () => {
      const from = (Date.now() / layer.period + layer.phase) % 1;
      v.setValue(from);
      anim = Animated.timing(v, {
        toValue: 1, duration: (1 - from) * layer.period, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
      });
      anim.start(({ finished }) => { if (finished && alive) go(); });
    };
    go();
    return () => { alive = false; anim?.stop(); };
  }, [running, layer, v]);
  const i = (outputRange: number[] | string[]) => v.interpolate({ inputRange: STEPS, outputRange: outputRange as number[] });
  return (
    <Animated.Image source={layer.src} resizeMode="stretch" fadeDuration={0}
      style={{
        position: 'absolute', left: 0, top: 0, width, height,
        transform: [
          { translateX: i(wave(width * layer.dx, 0)) },
          { translateY: i(wave(height * layer.dy, 0.25)) },
          { rotate: i(wave(layer.turn, 0.1).map((d) => `${d}deg`)) },
          { scale: i(wave(0.16, 0.5).map((s) => layer.scale + s)) },
        ],
      }} />
  );
}

export function SmokeBg({ active = true }: { active?: boolean }) {
  const [awake, setAwake] = useState(AppState.currentState !== 'background');
  // Con las animaciones desactivadas en Android, el humo se queda quieto.
  const [still, setStill] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAwake(s === 'active'));
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const rm = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => { sub.remove(); rm.remove(); };
  }, []);
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, overflow: 'hidden' }]}>
      {LAYERS.map((l) => <Layer key={l.period} layer={l} running={active && awake && !still} />)}
    </View>
  );
}
