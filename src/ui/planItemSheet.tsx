/** Alta y edición de un gasto de un plan, sin salir del plan. */
import React, { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { deletePlanItem, saveCategory, savePlanItem } from '../data/repo';
import { centsToInput, parseCents } from '../domain/money';
import type { PlanItem } from '../domain/types';
import { useDialog } from './dialog';
import { AmountField, Button, Field, Icon, Label, Sheet, Txt, useAccent } from './kit';
import { useMoney } from './money';
import { DateField } from './pickers';
import { useStore } from './store';
import { C, SWATCHES } from './theme';

const SUGGESTED = [{ name: 'Alojamiento', icon: 'home', color: '#2EE59D' }];

export function PlanItemSheet({ planId, item, lastCategory, onClose }: {
  planId: number; item: PlanItem | null; lastCategory: number | null; onClose: () => void;
}) {
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const accent = useAccent();
  const { symbol } = useMoney();
  const active = data.categories.filter((c) => c.kind === 'expense' && (!c.archived || c.id === item?.category_id));
  const fallback = active.find((c) => c.id === lastCategory)?.id ?? active.find((c) => c.name === 'Otros')?.id ?? active[0]?.id ?? null;
  const [concept, setConcept] = useState(item?.concept ?? '');
  const [category, setCategory] = useState<number | null>(item?.category_id ?? fallback);
  const [amount, setAmount] = useState(item ? centsToInput(item.estimated_cents) : '');
  const [real, setReal] = useState(item?.done ? centsToInput(item.real_cents ?? 0) : '');
  const [date, setDate] = useState<string | null>(item?.date ?? null);
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [naming, setNaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [added, setAdded] = useState('');
  const busy = useRef(false);

  const createCategory = async (name: string, icon: string, color: string) => {
    const clean = name.trim();
    if (!clean) return setError('Escribe el nombre de la categoría.');
    const found = data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name.toLocaleLowerCase() === clean.toLocaleLowerCase());
    let id = found?.id ?? 0;
    if (!found && !(await mutate(async (db) => { id = await saveCategory(db, { name: clean, kind: 'expense', icon, color }); }))) return;
    setCategory(id);
    setNaming(false);
    setNewName('');
    setError('');
  };

  const save = async (another: boolean) => {
    if (busy.current) return;
    setAdded('');
    const cents = parseCents(amount);
    if (!concept.trim()) return setError('Escribe el nombre del gasto.');
    if (cents == null || cents <= 0) return setError('Escribe el importe estimado, por ejemplo 40.');
    if (category == null) return setError('Elige una categoría.');
    let paid: number | null = null;
    if (real.trim()) {
      paid = parseCents(real);
      if (paid == null || paid < 0) return setError('El importe real no es válido. Déjalo vacío si aún no lo has pagado.');
    } else if (item?.done) return setError('Este gasto está realizado: indica cuánto pagaste. Para dejarlo pendiente, toca su casilla en la lista.');
    setError('');
    busy.current = true;
    const ok = await mutate((db) => savePlanItem(db, planId, { concept, category_id: category, estimated_cents: cents, date, notes, real_cents: paid }, item?.id));
    busy.current = false;
    if (!ok) return;
    if (!another) return onClose();
    setAdded(concept.trim());
    setConcept(''); setAmount(''); setReal(''); setDate(null); setNotes('');
  };

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Eliminar gasto', confirmLabel: 'Eliminar', destructive: true,
      message: item!.transaction_id !== null
        ? `Se quitará «${item!.concept}» del plan. El movimiento real que tiene vinculado se conserva en Activity.`
        : `Se quitará «${item!.concept}» del plan.`,
    });
    if (ok && (await mutate((db) => deletePlanItem(db, item!.id)))) onClose();
  };

  const chip = (key: string, label: string, icon: string, color: string, on: boolean, press: () => void) => (
    <Pressable key={key} onPress={press} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? color + '2E' : C.surface2, borderWidth: 1, borderColor: on ? color : C.border }}>
      <Icon name={icon} size={17} color={on ? C.text : color} />
      <Txt size={13} weight="medium" color={on ? C.text : C.dim}>{label}</Txt>
    </Pressable>
  );

  return (
    <Sheet visible onClose={onClose} title={item ? 'Editar gasto' : 'Añadir gasto'}>
      <View style={{ gap: 15, paddingHorizontal: 4 }}>
        {!!added && <Txt size={13} color={C.green}>✓ «{added}» añadido. Apunta el siguiente.</Txt>}
        <Field label="Nombre del gasto" value={concept} onChangeText={setConcept} placeholder="Billete de ida" maxLength={120} accessibilityLabel="Nombre del gasto" />
        <AmountField label="Importe estimado" value={amount} onChange={setAmount} symbol={symbol} />
        <View>
          <Label>Categoría</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {active.map((c) => chip(String(c.id), c.name, c.icon, c.color, c.id === category, () => setCategory(c.id)))}
            {SUGGESTED.filter((x) => !active.some((c) => c.name.toLocaleLowerCase() === x.name.toLocaleLowerCase()))
              .map((x) => chip(x.name, x.name, x.icon, x.color, false, () => { createCategory(x.name, x.icon, x.color); }))}
            {!naming && chip('new', 'Nueva categoría', 'plus', accent, false, () => setNaming(true))}
          </View>
          {naming && (
            <View style={{ gap: 9, marginTop: 12 }}>
              <Field label="Nombre de la categoría" value={newName} onChangeText={setNewName} placeholder="Gasolina" maxLength={60} accessibilityLabel="Nombre de la categoría" autoFocus />
              <Button label="Crear categoría" icon="check" variant="ghost" onPress={() => { createCategory(newName, 'tag', SWATCHES[data.categories.length % SWATCHES.length]); }} />
            </View>
          )}
        </View>
        <AmountField label="Importe real (si ya lo has pagado)" value={real} onChange={setReal} symbol={symbol} color={C.green} />
        <DateField label="Fecha (opcional)" value={date} onChange={setDate} onClear={() => setDate(null)} placeholder="Sin fecha" />
        <Field label="Notas (opcional)" value={notes} onChangeText={setNotes} multiline maxLength={1000} placeholder="Detalles" accessibilityLabel="Notas" />
        {!!error && <Txt size={13} color={C.red}>{error}</Txt>}
        <Button label={item ? 'Guardar cambios' : 'Guardar gasto'} icon="check" onPress={() => { save(false); }} />
        {!item && <Button label="Guardar y añadir otro" icon="plus" variant="ghost" onPress={() => { save(true); }} />}
        {item && <Button label="Eliminar gasto" icon="trash-can-outline" variant="ghost" color={C.red} onPress={remove} />}
      </View>
    </Sheet>
  );
}
