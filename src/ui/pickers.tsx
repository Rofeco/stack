/** Selectores nativos de fecha y hora de Android. */
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React from 'react';
import { View } from 'react-native';
import { formatDate, today } from '../domain/dates';
import { Icon, Label, Press, Txt } from './kit';
import { C } from './theme';

const pad = (n: number) => String(n).padStart(2, '0');

function Box({ label, icon, text, muted, onPress, onClear }: {
  label: string; icon: string; text: string; muted: boolean; onPress: () => void; onClear?: () => void;
}) {
  return (
    <View>
      <Label>{label}</Label>
      <Press onPress={onPress} label={label}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingLeft: 14, paddingRight: 6, minHeight: 54 }}>
        <Icon name={icon} size={20} color={C.dim} />
        <Txt color={muted ? C.faint : C.text} style={{ flex: 1 }}>{text}</Txt>
        {onClear && !muted && (
          <Press onPress={onClear} label="Quitar" style={{ padding: 10 }}>
            <Icon name="close" size={19} color={C.dim} />
          </Press>
        )}
      </Press>
    </View>
  );
}

export function DateField({ label, value, onChange, onClear, placeholder = 'Elegir fecha', min, max }: {
  label: string; value: string | null; onChange: (v: string) => void; onClear?: () => void;
  placeholder?: string; min?: string; max?: string;
}) {
  const toDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  };
  const open = () =>
    DateTimePickerAndroid.open({
      mode: 'date',
      value: toDate(value ?? today()),
      minimumDate: min ? toDate(min) : undefined,
      maximumDate: max ? toDate(max) : undefined,
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
      },
    });
  return <Box label={label} icon="calendar" text={value ? formatDate(value) : placeholder} muted={!value} onPress={open} onClear={onClear} />;
}

export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const open = () => {
    const [h, m] = value.split(':').map(Number);
    DateTimePickerAndroid.open({
      mode: 'time',
      is24Hour: true,
      value: new Date(2020, 0, 15, h, m),
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
      },
    });
  };
  return <Box label={label} icon="clock-outline" text={value} muted={false} onPress={open} />;
}
