/** Pantalla de bloqueo. Mientras está activa, la app queda oculta y no recibe toques. */
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Image, Keyboard, View } from 'react-native';
import { native } from '../native';
import { AUTH_MESSAGES, authenticate, authRunning, type AuthResult } from './biometrics';
import { Button, Txt } from './kit';
import { setLocked, useLocked } from './lockState';
import { useStore } from './store';
import { SmokeBg } from './smoke';
import { C } from './theme';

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
      {locked && <SmokeBg />}
      {locked && (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, gap: 18 }}>
          <Image source={require('../../assets/logo.png')} style={{ width: 132, height: 132, borderRadius: 38 }} />
          <Txt size={24} weight="bold" center>Buck Me está bloqueada</Txt>
          <Txt color={C.dim} center style={{ lineHeight: 21, maxWidth: 320 }}>
            {problem ? AUTH_MESSAGES[problem] : 'Usa tu huella o tu rostro para ver tus finanzas.'}
          </Txt>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
            <Button label="Desbloquear" icon="fingerprint" onPress={unlock} />
            {(problem === 'not-enrolled' || problem === 'unavailable') && (
              <Button label="Abrir ajustes de Android" variant="ghost" onPress={() => { native?.openSettings('security'); }} />
            )}
          </View>
        </View>
      )}
    </View>
  );
}
