import { useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { saveGoal } from '../../src/data/repo';
import { centsToInput, parseCents } from '../../src/domain/money';
import { useDialog } from '../../src/ui/dialog';
import { AmountField, Button, ColorPicker, Field, goBack, IconPicker, Missing, Page } from '../../src/ui/kit';
import { useMoney } from '../../src/ui/money';
import { GOAL_ICONS } from '../../src/ui/options';
import { DateField } from '../../src/ui/pickers';
import { useStore } from '../../src/ui/store';
import { SWATCHES } from '../../src/ui/theme';

export default function GoalForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const { symbol } = useMoney();
  const g = id ? data.goals.find((x) => x.id === Number(id)) : undefined;
  const [name, setName] = useState(g?.name ?? '');
  const [description, setDescription] = useState(g?.description ?? '');
  const [target, setTarget] = useState(g ? centsToInput(g.target_cents) : '');
  const [deadline, setDeadline] = useState<string | null>(g?.deadline ?? null);
  const [color, setColor] = useState(g?.color ?? SWATCHES[0]);
  const [icon, setIcon] = useState(g?.icon ?? 'target');
  const busy = useRef(false);
  if (id && !g) return <Missing what="Este objetivo" />;

  const save = async () => {
    if (busy.current) return;
    const cents = parseCents(target);
    if (cents == null || cents <= 0) return dialog.alert('Revisa esto', 'Escribe una cantidad objetivo válida mayor que cero.');
    busy.current = true;
    const ok = await mutate((db) => saveGoal(db, { name, description, target_cents: cents, deadline, color, icon }, g?.id));
    busy.current = false;
    if (ok) goBack();
  };

  return (
    <Page title={g ? 'Editar objetivo' : 'Nuevo objetivo'}>
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Viaje a Japón" maxLength={80} />
      <AmountField label="Cantidad objetivo" value={target} onChange={setTarget} symbol={symbol} />
      <Field label="Descripción (opcional)" value={description} onChangeText={setDescription} multiline maxLength={1000} placeholder="Para qué estás ahorrando" />
      <DateField label="Fecha límite (opcional)" value={deadline} onChange={setDeadline} onClear={() => setDeadline(null)} placeholder="Sin fecha límite" />
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} onChange={setIcon} icons={GOAL_ICONS} color={color} />
      <Button label={g ? 'Guardar cambios' : 'Crear objetivo'} icon="check" onPress={save} />
    </Page>
  );
}
