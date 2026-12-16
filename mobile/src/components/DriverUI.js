import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHomeType } from '../theme/homeDesign';
import { driverColors as C, driverStyles as s } from '../theme/driverDesign';

const pendingStatuses = ['pending', 'scheduled', 'confirmed'];
export const isPending = stop => pendingStatuses.includes(stop.status);

const states = {
  delivered: { label: 'Delivered', icon: 'checkmark-circle-outline', color: C.forest, background: C.sage },
  pending: { label: 'Pending', icon: 'ellipse-outline', color: C.forest, background: C.inset },
  paused: { label: 'Paused', icon: 'pause-circle-outline', color: C.muted, background: C.inset },
  issue: { label: 'Issue', icon: 'flag-outline', color: C.danger, background: C.dangerTint }
};
export const driverStatus = stop => states[isPending(stop) ? 'pending' : stop.status] || states.issue;

const tones = { light: s.buttonLight, selected: s.buttonSelected, primary: s.buttonPrimary, danger: s.buttonDanger };

export function DriverButton({ label, icon, trailing, iconOnly, tone = 'light', bare,
  selected, busy, disabled, onPress, style }) {
  const type = useHomeType();
  const [focused, setFocused] = useState(false);
  const color = tone === 'primary' || tone === 'danger' ? C.onForest : C.forest;
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected, busy, disabled: Boolean(disabled || busy) }}
    disabled={disabled || busy} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => [s.button, (!bare || tone !== 'light') && tones[tone],
      iconOnly && s.buttonIcon, style, focused && s.focused, pressed && s.pressed, disabled && s.disabled]}>
    {busy ? <ActivityIndicator size="small" color={color} /> : icon ? <Ionicons name={icon} color={color} size={17} /> : null}
    {!iconOnly ? <Text style={[s.buttonText, type.strong, { color }]}>{label}</Text> : null}
    {!busy && trailing ? <Ionicons name={trailing} color={color} size={16} /> : null}
  </Pressable>;
}

export function DriverStopRow({ stop, index, active, disabled, onPress }) {
  const type = useHomeType();
  const state = driverStatus(stop);
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active, disabled }}
    accessibilityLabel={`Stop ${index + 1}, ${stop.customerName}, ${state.label}`}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [
      s.stopRow, active && s.stopRowActive, pressed && s.pressed
    ]}>
    <View style={[s.stopNumber, active && s.stopNumberActive]}>
      <Text style={[s.stopNumberText, type.strong]}>{index + 1}</Text>
    </View>
    <View style={s.grow}>
      <Text numberOfLines={1} style={[s.body, type.strong]}>{stop.customerName}</Text>
      <Text numberOfLines={1} style={[s.small, type.body]}>{[state.label, stop.slot].filter(Boolean).join(' · ')}</Text>
    </View>
    <Ionicons name={state.icon} color={state.color} size={18} />
  </Pressable>;
}

export function DriverSheet({ visible, title, detail, onClose, children }) {
  const type = useHomeType();
  const insets = useSafeAreaInsets();
  return <Modal transparent visible={visible} onRequestClose={onClose} animationType="fade">
    <View style={s.overlay}>
      <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.sheetKeyboard, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={s.sheet}>
          <View style={s.sheetHeader}>
            <View style={s.grow}>
              <Text accessibilityRole="header" style={[s.sheetTitle, type.display]}>{title}</Text>
              {detail ? <Text style={[s.small, type.body]}>{detail}</Text> : null}
            </View>
            <DriverButton icon="close-outline" label="Close" iconOnly onPress={onClose} />
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}
