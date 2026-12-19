// mobile/src/components/VacationModal.js
import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Alert } from '../utils/alerts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HomeColors as C } from '../theme/homeDesign';
import { api } from '../api/client';
import { deliveryDate } from '../utils/dates';

export default function VacationModal({ visible, onClose, onVacationSet }) {
  const insets = useSafeAreaInsets();
  const tomorrow = deliveryDate(1);
  const nextWeek = deliveryDate(7);

  const [startDate, setStartDate] = useState(tomorrow);
  const [endDate, setEndDate] = useState(nextWeek);
  const [loading, setLoading] = useState(false);

  const handleApplyVacation = async () => {
    if (!startDate || !endDate) {
      Alert.alert('Required', 'Please enter both start and end dates.');
      return;
    }
    if (startDate > endDate) {
      Alert.alert('Invalid Range', 'Vacation start date must be before or equal to end date.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.setVacation(startDate, endDate);
      if (res.success) {
        Alert.alert('Vacation Mode Activated', res.message);
        if (onVacationSet) onVacationSet();
        onClose();
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to pause deliveries.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { paddingBottom: Math.max(24, insets.bottom + 8) }]}>
          {/* Drag Handle */}
          <View style={styles.dragPill} />

          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.kicker}>DELIVERY PREFERENCES</Text>
              <Text style={styles.title}>Vacation pause</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close vacation settings" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={C.forest} />
            </TouchableOpacity>
          </View>

          <View style={styles.content}>
            <Text style={styles.description}>
              Pause active subscription deliveries between the selected dates.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>PAUSE FROM (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={C.muted}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>LAST PAUSED DAY (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={C.muted}
                autoCapitalize="none"
              />
            </View>

            {/* Quick Presets */}
            <Text style={styles.presetLabel}>QUICK TRAVEL PRESETS</Text>
            <View style={styles.presetRow}>
              <TouchableOpacity
                style={styles.presetBtn}
                onPress={() => {
                  setStartDate(tomorrow);
                  setEndDate(deliveryDate(3));
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.presetBtnText}>Weekend (3 Days)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.presetBtn}
                onPress={() => {
                  setStartDate(tomorrow);
                  setEndDate(deliveryDate(7));
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.presetBtnText}>1 Week (7 Days)</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.noticeBox}>
              <Ionicons name="information-circle" size={16} color={C.onGold} />
              <Text style={styles.noticeText}>
                Daily cutoff is 04:00 AM. Changes for tomorrow morning must be confirmed before midnight.
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={handleApplyVacation}
              disabled={loading}
              style={[styles.saveBtn, loading && { opacity: 0.7 }]}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={C.onForest} />
              ) : (
                <Text style={styles.saveBtnText}>Pause Deliveries for Selected Range</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: C.scrim,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: C.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  dragPill: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.forestAccent,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: C.line,
    paddingBottom: 14,
  },
  kicker: {
    fontSize: 9.5,
    letterSpacing: 1.1,
    fontWeight: '800',
    color: C.onGold,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: C.forest,
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: C.sage,
    borderRadius: 16,
  },
  content: {
    marginTop: 14,
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    color: C.muted,
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 9,
    letterSpacing: 0.9,
    fontWeight: '800',
    color: C.muted,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: C.paper,
    borderWidth: 1.2,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: C.forest,
    fontVariant: ['tabular-nums'],
  },
  presetLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: C.muted,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  presetBtn: {
    flex: 1,
    backgroundColor: C.sage,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  presetBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.forest,
  },
  noticeBox: {
    flexDirection: 'row',
    backgroundColor: C.gold,
    padding: 10,
    borderRadius: 8,
    gap: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  noticeText: {
    fontSize: 11,
    color: C.onGold,
    flex: 1,
  },
  footer: {},
  saveBtn: {
    backgroundColor: C.forest,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: C.onForest,
    fontWeight: '700',
    fontSize: 14,
  },
});
