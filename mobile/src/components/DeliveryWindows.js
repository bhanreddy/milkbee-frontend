import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../api/client';
import { Colors } from '../theme/colors';

export function useDeliveryWindows(value) {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(() => {
    const id = ++sequence.current;
    setError('');
    return api.getStoreSettings(true).then(data => {
      if (id === sequence.current) setSettings(data);
    }).catch(failure => { if (id === sequence.current) setError(failure.message); });
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    return () => { sequence.current++; };
  }, [load]));
  const slots = settings?.slots || [];
  const selected = slots.find(slot => slot.id === value) || slots[0];
  return { slots, selected, error, loading: !settings && !error, retry: load,
    referral: settings?.referral, pricing: settings?.pricing };
}

export default function DeliveryWindows({ windows, onChange, disabled }) {
  if (windows.error) {
    return <Text accessibilityRole="button" onPress={windows.retry} style={styles.error}>{windows.error} Try again</Text>;
  }
  if (!windows.slots.length) return <ActivityIndicator accessibilityLabel="Loading delivery windows" color={Colors.primary} />;
  return <View accessibilityRole="radiogroup" accessibilityLabel="Delivery windows" style={styles.row}>
    {windows.slots.map(slot => {
      const checked = windows.selected?.id === slot.id;
      return <Pressable key={slot.id} accessibilityRole="radio" accessibilityState={{ checked, disabled }}
        style={[styles.slot, checked && styles.selected]} disabled={disabled} onPress={() => onChange(slot.id)}>
        <Text style={styles.name}>{slot.name}</Text>
        <Text style={styles.time}>{slot.window}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { flexGrow: 1, minWidth: 125, maxWidth: '100%', borderRadius: 10, borderWidth: 1, borderColor: Colors.divider,
    backgroundColor: Colors.white, padding: 10, gap: 3 },
  selected: { backgroundColor: Colors.selection, borderColor: Colors.selectionBorder },
  name: { color: Colors.primary, fontSize: 14, fontWeight: '800' },
  time: { color: Colors.textSecondary, fontSize: 13 },
  error: { color: Colors.terracottaDark }
});
