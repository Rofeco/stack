/** Diálogos propios (aviso y confirmación) con la estética de la app. */
import React, { createContext, useContext, useMemo, useState } from 'react';
import { Modal, View } from 'react-native';
import { Button, Txt } from './kit';
import { useLocked } from './lockState';
import { C } from './theme';

interface State {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  resolve: (ok: boolean) => void;
}

interface Api {
  alert: (title: string, message: string) => void;
  confirm: (o: { title: string; message: string; confirmLabel: string; destructive?: boolean }) => Promise<boolean>;
}

const Ctx = createContext<Api | null>(null);

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const locked = useLocked();
  const api = useMemo<Api>(
    () => ({
      alert: (title, message) => setState({ title, message, resolve: () => {} }),
      confirm: (o) => new Promise((resolve) => setState({ ...o, resolve })),
    }),
    [],
  );
  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  return (
    <Ctx.Provider value={api}>
      {children}
      <Modal visible={!!state && !locked} transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(false)}>
        <View style={{ flex: 1, backgroundColor: '#000C', justifyContent: 'center', padding: 28 }}>
          {state && (
            <View style={{ backgroundColor: C.surface2, borderRadius: 24, padding: 22, gap: 12, borderWidth: 1, borderColor: C.border }}>
              <Txt size={19} weight="bold">{state.title}</Txt>
              <Txt color={C.dim} style={{ lineHeight: 21 }}>{state.message}</Txt>
              <View style={{ gap: 8, marginTop: 8 }}>
                {state.confirmLabel ? (
                  <>
                    <Button label={state.confirmLabel} onPress={() => close(true)} color={state.destructive ? C.red : undefined} />
                    <Button label="Cancelar" variant="ghost" onPress={() => close(false)} />
                  </>
                ) : (
                  <Button label="Entendido" onPress={() => close(true)} />
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </Ctx.Provider>
  );
}

export function useDialog() {
  const d = useContext(Ctx);
  if (!d) throw new Error('useDialog fuera de DialogProvider');
  return d;
}
