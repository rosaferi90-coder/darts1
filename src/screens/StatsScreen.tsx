import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';

export type StatsRange = '14d' | '30d' | '360d' | 'all';

export function StatsScreen({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 20, fontWeight: '700' }}>Statisztika</Text>
        <Pressable onPress={onBack}><Text>Vissza</Text></Pressable>
      </View>
      {children}
    </ScrollView>
  );
}
