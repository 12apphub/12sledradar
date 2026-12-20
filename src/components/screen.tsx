import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
import { C } from '@/lib/theme';

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 14 }}>
      <Text style={u.h1}>{title}</Text>
      {children}
    </ScrollView>
  );
}

export function Card({ title, body }: { title: string; body?: string }) {
  return (
    <View style={u.card}>
      <Text style={u.cardTitle}>{title}</Text>
      <Text style={u.dim}>{body ?? t('soon')}</Text>
    </View>
  );
}

export function Button({ label, kind = 'main', onPress }: { label: string; kind?: 'main' | 'ghost' | 'danger'; onPress?: () => void }) {
  const bg = kind === 'main' ? C.accent : kind === 'danger' ? C.red : 'transparent';
  const color = kind === 'main' ? C.onAccent : C.text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[u.btn, { backgroundColor: bg, borderWidth: kind === 'ghost' ? 1 : 0 }]}>
      <Text style={[u.btnText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const u = StyleSheet.create({
  h1: { color: C.text, fontSize: 30, fontWeight: '800' },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 16, gap: 6 },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  dim: { color: C.dim, fontSize: 15 },
  btn: { height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderColor: '#3a4148' },
  btnText: { fontSize: 16, fontWeight: '700' },
});
