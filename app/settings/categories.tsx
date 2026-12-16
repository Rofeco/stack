import React, { useState } from 'react';
import { View } from 'react-native';
import { removeCategory, restoreCategory, saveCategory } from '../../src/data/repo';
import type { Category, FlowType } from '../../src/domain/types';
import { useDialog } from '../../src/ui/dialog';
import { Button, Card, ColorPicker, Field, IconBadge, IconButton, IconPicker, Page, Section, Segmented, Txt } from '../../src/ui/kit';
import { CATEGORY_ICONS } from '../../src/ui/options';
import { useStore } from '../../src/ui/store';
import { C, SWATCHES } from '../../src/ui/theme';

export default function Categories() {
  const { data, mutate } = useStore();
  const dialog = useDialog();
  const [kind, setKind] = useState<FlowType>('expense');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(SWATCHES[0]);
  const [icon, setIcon] = useState(CATEGORY_ICONS[0]);

  const start = (c: Category | 'new') => {
    setEditing(c);
    setName(c === 'new' ? '' : c.name);
    setColor(c === 'new' ? SWATCHES[0] : c.color);
    setIcon(c === 'new' ? CATEGORY_ICONS[0] : c.icon);
  };

  const save = async () => {
    if (await mutate((db) => saveCategory(db, { name, kind, color, icon }, editing === 'new' ? undefined : editing!.id)))
      setEditing(null);
  };

  const remove = async (c: Category) => {
    if (!(await dialog.confirm({ title: 'Eliminar categoría', message: `Si «${c.name}» tiene movimientos, se archivará para no alterar tu historial. Su presupuesto, si lo tiene, se eliminará.`, confirmLabel: 'Eliminar', destructive: true }))) return;
    if (await mutate((db) => removeCategory(db, c.id))) setEditing(null);
  };

  if (editing)
    return (
      <Page title={editing === 'new' ? 'Nueva categoría' : 'Editar categoría'}>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} placeholder="Mascota" />
        <ColorPicker value={color} onChange={setColor} />
        <IconPicker value={icon} onChange={setIcon} icons={CATEGORY_ICONS} color={color} />
        <Button label="Guardar" icon="check" onPress={save} />
        <Button label="Cancelar" variant="ghost" onPress={() => setEditing(null)} />
      </Page>
    );

  const list = data.categories.filter((c) => c.kind === kind);
  const active = list.filter((c) => !c.archived);
  const archived = list.filter((c) => c.archived);
  return (
    <Page title="Categorías" right={<IconButton icon="plus" label="Nueva categoría" onPress={() => start('new')} />}>
      <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Gastos' }, { value: 'income', label: 'Ingresos' }]} />
      {active.map((c) => (
        <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11 }}>
          <IconBadge icon={c.icon} color={c.color} size={38} />
          <Txt weight="medium" style={{ flex: 1 }} lines={1}>{c.name}</Txt>
          <IconButton icon="pencil-outline" label={`Editar ${c.name}`} onPress={() => start(c)} />
          <IconButton icon="trash-can-outline" label={`Eliminar ${c.name}`} color={C.red} onPress={() => remove(c)} />
        </Card>
      ))}
      {archived.length > 0 && <Section title="Archivadas" />}
      {archived.map((c) => (
        <Card key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, opacity: 0.7 }}>
          <IconBadge icon={c.icon} color={c.color} size={38} />
          <View style={{ flex: 1 }}><Txt weight="medium" lines={1}>{c.name}</Txt></View>
          <IconButton icon="restore" label={`Restaurar ${c.name}`} onPress={() => { mutate((db) => restoreCategory(db, c.id)); }} />
        </Card>
      ))}
    </Page>
  );
}
