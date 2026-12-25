/** Pantalla de bloqueo. Mientras está activa, la app queda oculta y no recibe toques. */
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, BackHandler, Easing, Image, Keyboard, Pressable, View } from 'react-native';
import { native } from '../native';
import { AUTH_MESSAGES, authenticate, authRunning, type AuthResult } from './biometrics';
import { Button, Icon, Txt } from './kit';
import { setLocked, useLocked } from './lockState';
import { useStore } from './store';
import { SmokeBg } from './smoke';
import { C } from './theme';

/** Huella grande con un halo que respira despacio: invita a tocar sin distraer. */
function Fingerprint({ onPress }: { onPress: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    // Con las animaciones del móvil desactivadas, el halo se queda quieto.
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (!alive) return;
      if (still) return t.setValue(0.5);
      loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }));
      loop.start();
    });
    return () => { alive = false; loop?.stop(); };
  }, [t]);
  const ring = (scale: [number, number], phase: number) => ({
    position: 'absolute' as const, width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: '#D6C2FF',
    opacity: t.interpolate({ inputRange: [0, 1], outputRange: phase ? [0.05, 0.5] : [0.5, 0.05] }),
    transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: scale }) }],
  });
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Huella dactilar" hitSlop={14}
      style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center', marginVertical: 6 }}>
      <Animated.View style={ring([1, 1.55], 0)} />
      <Animated.View style={ring([1.25, 1.0], 1)} />
      <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: '#FFFFFF1F', borderWidth: 1, borderColor: '#FFFFFF55', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 30px #2A0A6BCC' }}>
        <Icon name="fingerprint" size={58} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const enabled = useStore().data.settings.biometric_lock;
  const lockedFlag = useLocked();
  const locked = enabled && lockedFlag;
  const [problem, setProblem] = useState<Exclude<AuthResult, 'ok'> | null>(null);
  // El contenido no se monta hasta el primer desbloqueo; después se conserva, oculto.
  const [mounted, setMounted] = useState(!enabled);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (!enabled) setLocked(false);
    native?.setLockEnabled(enabled);
  }, [enabled]);

  useEffect(() => {
    if (!locked) setMounted(true);
  }, [locked]);

  const unlock = useCallback(async () => {
    if (authRunning()) return;
    setProblem(null);
    const r = await authenticate('Desbloquear Buck Me');
    if (r === 'ok') {
      if (AppState.currentState !== 'background') setLocked(false);
    } else setProblem(r);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!enabledRef.current) return;
      if (state === 'background' && !authRunning()) {
        setLocked(true);
        Keyboard.dismiss();
        DateTimePickerAndroid.dismiss('date').catch(() => {});
        DateTimePickerAndroid.dismiss('time').catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!locked) {
      native?.uncover();
      return;
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    // Con la pantalla de bloqueo ya pintada se puede quitar la tapa nativa y pedir la huella.
    let frame = 0;
    const show = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          native?.uncover();
          unlock();
        });
      });
    };
    if (AppState.currentState === 'active') show();
    let wasBackground = AppState.currentState !== 'active';
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasBackground = true;
      if (state === 'active') {
        native?.uncover();
        if (wasBackground) {
          wasBackground = false;
          show();
        }
      }
    });
    return () => {
      back.remove();
      sub.remove();
      cancelAnimationFrame(frame);
    };
  }, [locked, unlock]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {mounted && (
        <View style={{ flex: 1, display: locked ? 'none' : 'flex' }}
          importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>
          {children}
        </View>
      )}
      {locked && <SmokeBg variant="violet" />}
      {locked && (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, gap: 16 }}>
          <Image source={require('../../assets/logo.png')} style={{ width: 118, height: 118, borderRadius: 34, borderWidth: 1, borderColor: '#FFFFFF33' }} />
          <Txt size={24} weight="bold" center>Buck Me está bloqueada</Txt>
          <Txt color="#E0D2FF" center style={{ lineHeight: 21, maxWidth: 320 }}>
            {problem ? AUTH_MESSAGES[problem] : 'Usa tu huella o tu rostro para ver tus finanzas.'}
          </Txt>
          <Fingerprint onPress={unlock} />
          <Txt size={13} color="#CDBBFF" center>Toca la huella para desbloquear</Txt>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 4 }}>
            <Button label="Desbloquear" icon="fingerprint" color="#8F55F5" onPress={unlock} />
            {(problem === 'not-enrolled' || problem === 'unavailable') && (
              <Button label="Abrir ajustes de Android" variant="ghost" onPress={() => { native?.openSettings('security'); }} />
            )}
          </View>
        </View>
      )}
    </View>
  );
}
