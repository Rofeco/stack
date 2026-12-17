/** El saldo total de Home, presentado como una tarjeta. Es decorativa: no lleva datos bancarios. */
import React from 'react';
import { Image, View } from 'react-native';
import { Icon, Txt } from './kit';
import { Money } from './money';

const SOFT = '#E3D4FF';

export function BalanceCard({ total, available, reserved, glow }: { total: number; available: number; reserved: number; glow: boolean }) {
  return (
    <View style={[{ borderRadius: 24, backgroundColor: '#4E19AC', width: '100%', maxWidth: 420, alignSelf: 'center' },
      glow && { boxShadow: '0px 10px 34px #7D34F066' }]}>
      <View style={{ borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFF2B', aspectRatio: 1.66, padding: 19, justifyContent: 'space-between' }}>
        <Image source={require('../../assets/card.png')} resizeMode="cover" fadeDuration={0}
          style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('../../assets/splash-icon.png')} style={{ width: 34, height: 34 }} />
          <Txt size={15} weight="bold" style={{ flex: 1, letterSpacing: 1 }}>Buck Me</Txt>
          <View style={{ width: 40, height: 30, borderRadius: 7, backgroundColor: '#D9C59A', borderWidth: 1, borderColor: '#FFFFFF66', justifyContent: 'space-evenly' }}>
            <View style={{ height: 1, backgroundColor: '#7A6738' }} />
            <View style={{ height: 1, backgroundColor: '#7A6738' }} />
            <View style={{ position: 'absolute', left: 13, top: 4, width: 12, height: 20, borderRadius: 4, borderWidth: 1, borderColor: '#7A6738', backgroundColor: '#D9C59A' }} />
          </View>
          <Icon name="contactless-payment" size={27} color={SOFT} />
        </View>
        <View style={{ gap: 1 }}>
          <Txt size={13} weight="medium" color={SOFT}>Saldo total</Txt>
          <Money cents={total} size={39} weight="bold" fit color="#FFFFFF" />
        </View>
        <View style={{ flexDirection: 'row', gap: 12, borderTopWidth: 1, borderTopColor: '#FFFFFF22', paddingTop: 9 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt size={10} color={SOFT}>Disponible</Txt>
            <Money cents={available} size={16} color={available < 0 ? '#FF9AA8' : '#FFFFFF'} fit />
          </View>
          <View style={{ flex: 1, gap: 1, alignItems: 'flex-end' }}>
            <Txt size={10} color={SOFT}>Reservado</Txt>
            <Money cents={reserved} size={16} color="#FFFFFF" fit />
          </View>
        </View>
      </View>
    </View>
  );
}
