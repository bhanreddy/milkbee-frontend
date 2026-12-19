import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AdminColors as C } from '../theme/adminDesign';
import { useHomeType } from '../theme/homeDesign';
import { AdminButton as StoreButton } from './AdminUI';

export function Input({ label, value, onChangeText, multiline, readOnly, keyboardType, maxLength = 300, secureTextEntry, autoComplete, onSubmitEditing }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={!readOnly}
      maxLength={maxLength} multiline={multiline} keyboardType={keyboardType} secureTextEntry={secureTextEntry} autoComplete={autoComplete}
      onSubmitEditing={onSubmitEditing} style={[styles.input, multiline && styles.multiline, readOnly && styles.readOnly]} />
  </View>;
}

export function Feedback({ message, failure }) {
  if (!message) return null;
  return <Text accessibilityRole={failure ? 'alert' : undefined} accessibilityLiveRegion="polite"
    style={[styles.message, failure && styles.error]}>{message}</Text>;
}

export function useAdminAction() {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const pending = useRef(false);

  async function run(action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const message = await action();
      if (message) setFeedback({ message });
    } catch (error) {
      setFeedback({ message: error.message, failure: true });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { busy, feedback, run };
}

export function Pager({ page, hasMore, onChange, disabled }) {
  if (page === 1 && !hasMore) return null;
  return <View style={styles.pager}>
    <StoreButton label="Previous page" icon="chevron-back" tone="light" disabled={disabled || page === 1} onPress={() => onChange(page - 1)} />
    <Text style={styles.muted}>Page {page}</Text>
    <StoreButton label="Next page" endIcon="chevron-forward" tone="light" disabled={disabled || !hasMore} onPress={() => onChange(page + 1)} />
  </View>;
}

export function Search({ text, setText, onSearch, label }) {
  return <View style={styles.panel}>
    <View style={styles.searchRow}>
      <View style={styles.recordCopy}><Input label={label} value={text} onChangeText={setText} maxLength={100} onSubmitEditing={onSearch} /></View>
      <StoreButton label="Search" icon="search-outline" onPress={onSearch} />
    </View>
  </View>;
}

export function RecordButton({ title, detail, icon = 'document-text-outline', leading, trailing, disabled, onPress }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: Boolean(disabled) }}
    disabled={disabled} onPress={onPress} style={({ hovered, focused, pressed }) => [
      styles.recordButton, (hovered || pressed) && styles.readOnly, focused && styles.recordFocus
    ]}>
    {leading || <View style={styles.recordIcon}><Ionicons name={icon} size={20} color={C.forest} /></View>}
    <View style={styles.recordCopy}>
      <Text style={[styles.heading, type.strong]}>{title}</Text>
      {detail ? <Text style={[styles.muted, type.body]}>{detail}</Text> : null}
    </View>
    {trailing}
    <Ionicons name="chevron-forward" color={C.muted} size={16} />
  </Pressable>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, gap: 14 },
  stack: { gap: 15 },
  panel: { backgroundColor: C.surface, padding: 17, borderWidth: 1, borderColor: C.line, borderRadius: 16, gap: 13 },
  formStack: { gap: 12 },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  formColumn: { flexBasis: '48%', flexGrow: 1 },
  field: { gap: 6 },
  label: { color: C.ink, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  input: { minHeight: 44, padding: 10, borderWidth: 1, borderColor: C.field,
    borderRadius: 9, color: C.ink, backgroundColor: C.surface },
  readOnly: { backgroundColor: C.inset },
  multiline: { minHeight: 130, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  message: { backgroundColor: C.sage, color: C.forest, padding: 12, borderRadius: 10 },
  error: { backgroundColor: C.rose, color: C.red },
  heading: { color: C.ink, fontWeight: '700', fontSize: 15, lineHeight: 20 },
  muted: { color: C.muted, fontSize: 13, lineHeight: 19 },
  record: { gap: 9, padding: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.inset, borderRadius: 11 },
  recordButton: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderWidth: 1, borderColor: C.line,
    borderRadius: 12, backgroundColor: C.surface, minHeight: 60 },
  recordCopy: { flex: 1, minWidth: 0, gap: 3 },
  recordIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  recordFocus: { borderColor: C.ochre },
  pager: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }
});
