/**
 * Estado global: una foto del archivo JSON de datos. Toda escritura pasa por `mutate`,
 * que ejecuta la operación y recarga la foto, así que todas las pantallas se
 * actualizan solas después de cualquier cambio.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { getDb, resetCorruptData } from '../data/client';
import { loadSnapshot, UserError } from '../data/repo';
import { CorruptDataError, type JsonStore as DB } from '../data/store';
import { today as getToday } from '../domain/dates';
import type { Snapshot } from '../domain/types';
import { syncNative } from '../native';
import { configureSfx, done as sfxDone } from './sfx';
import { useDialog } from './dialog';
import { Button, Txt } from './kit';
import { SmokeBg } from './smoke';
import { C } from './theme';

interface Store {
  data: Snapshot;
  today: string;
  /** Devuelve true si la operación se guardó. Los errores se muestran al usuario. */
  mutate: (op: (db: DB) => Promise<unknown>) => Promise<boolean>;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const dialog = useDialog();
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [corrupt, setCorrupt] = useState(false);
  const [today, setToday] = useState(getToday);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCorrupt(false);
      setData(await loadSnapshot(await getDb()));
      syncNative();
    } catch (e) {
      console.error(e);
      setCorrupt(e instanceof CorruptDataError);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const startOver = useCallback(async () => {
    const ok = await dialog.confirm({
      title: 'Empezar de nuevo', confirmLabel: 'Apartar y continuar', destructive: true,
      message: 'Los archivos dañados se apartarán sin borrarlos y Buck Me se abrirá vacía. Después podrás importar una copia de seguridad desde Configuración.',
    });
    if (!ok) return;
    try {
      await resetCorruptData();
    } catch (e) {
      return dialog.alert('Algo ha fallado', e instanceof Error ? e.message : String(e));
    }
    load();
  }, [dialog, load]);

  useEffect(() => {
    load();
  }, [load]);

  const soundOn = data?.settings.sound_enabled ?? true;
  const soundVolume = data?.settings.sound_volume ?? 60;
  useEffect(() => {
    if (data) configureSfx(soundOn, soundVolume);
  }, [data !== null, soundOn, soundVolume]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tick = () => setToday(getToday());
    const sub = AppState.addEventListener('change', (state) => {
      tick();
      if (state === 'active') syncNative();
    });
    const id = setInterval(tick, 60_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);

  const mutate = useCallback<Store['mutate']>(
    async (op) => {
      try {
        const db = await getDb();
        await op(db);
        setData(await loadSnapshot(db));
        syncNative();
        sfxDone();
        return true;
      } catch (e) {
        if (!(e instanceof UserError)) console.error(e);
        dialog.alert(
          e instanceof UserError ? 'Revisa esto' : 'Algo ha fallado',
          e instanceof UserError ? e.message : `No se ha podido completar la operación.\n\n${e instanceof Error ? e.message : e}`,
        );
        return false;
      }
    },
    [dialog],
  );

  const value = useMemo(() => (data ? { data, today, mutate } : null), [data, today, mutate]);

  if (error)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 32, gap: 16 }}>
        <SmokeBg />
        <Txt size={20} weight="bold" center>No se han podido cargar tus datos</Txt>
        <Txt color={C.dim} center>{error}</Txt>
        <Button label="Reintentar" onPress={load} color="#8B3DFF" />
        {corrupt && <Button label="Empezar de nuevo" variant="ghost" onPress={startOver} />}
      </View>
    );
  if (!value)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}>
        <SmokeBg />
        <ActivityIndicator color="#8B3DFF" size="large" />
      </View>
    );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fuera de StoreProvider');
  return s;
}
