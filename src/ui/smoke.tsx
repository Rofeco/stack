/**
 * Fondo de humo oscuro. Tres capas en gris que derivan despacio con transformaciones
 * en el hilo nativo. La posición sale del reloj, así que una pantalla nueva pinta el
 * humo donde ya estaba: no vuelve a empezar al navegar.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { C } from './theme';

// Dos capas bastan para dar profundidad y cuestan poco a la GPU: se dibujan una vez
// como textura y solo se mueven.
const LAYERS = [
  { src: require('../../assets/smoke-a.png'), period: 47000, phase: 0, dx: 0.16, dy: 0.08, scale: 1.5, turn: 5 },
  { src: require('../../assets/smoke-b.png'), period: 61000, phase: 0.37, dx: -0.18, dy: 0.1, scale: 1.55, turn: -6 },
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
    <Animated.View renderToHardwareTextureAndroid shouldRasterizeIOS
      style={{
        position: 'absolute', left: 0, top: 0, width, height,
        transform: [
          { translateX: i(wave(width * layer.dx, 0)) },
          { translateY: i(wave(height * layer.dy, 0.25)) },
          { rotate: i(wave(layer.turn, 0.1).map((d) => `${d}deg`)) },
          { scale: i(wave(0.08, 0.5).map((s) => layer.scale + s)) },
        ],
      }}>
      <Image source={layer.src} resizeMode="stretch" fadeDuration={0} style={{ width, height }} />
    </Animated.View>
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
      {still
        // Sin animaciones: una sola imagen, sin giros ni escalados. Es lo más barato de pintar.
        ? <Image source={LAYERS[0].src} resizeMode="stretch" fadeDuration={0} style={StyleSheet.absoluteFill} />
        : LAYERS.map((l) => <Layer key={l.period} layer={l} running={active && awake} />)}
    </View>
  );
}
