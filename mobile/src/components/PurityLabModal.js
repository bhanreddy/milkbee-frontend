// mobile/src/components/PurityLabModal.js
import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { api } from '../api/client';

export default function PurityLabModal({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (visible) {
      api.getLabReport()
        .then(res => {
          if (res.success && res.report) {
            setReport(res.report);
          }
        })
        .catch(err => console.warn('Failed to fetch lab report:', err.message))
        .finally(() => setLoading(false));
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { paddingBottom: Math.max(20, insets.bottom + 8) }]}>
          {/* Drag Pill */}
          <View style={styles.dragPill} />

          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Batch report</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={22} color={Colors.primary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color={Colors.amber} />
              <Text style={styles.loadingText}>Loading batch report…</Text>
            </View>
          ) : report ? (
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
              {/* Batch Certificate Ribbon */}
              <View style={styles.badgeRow}>
                <View style={styles.verifiedStamp}>
                  <Ionicons name="shield-checkmark" size={16} color={Colors.pastureDark} />
                  <Text style={styles.verifiedText}>{report.isSample ? 'Sample report' : report.status}</Text>
                </View>
                <Text style={styles.batchId}>Batch {report.batchId}</Text>
              </View>

              {/* Meta grid */}
              <View style={styles.metaBox}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Harvest Milking:</Text>
                  <Text style={styles.metaVal}>{report.milkingTime} (Dawn)</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Cold-Chain Chiller:</Text>
                  <Text style={[styles.metaVal, { color: Colors.pastureDark, fontWeight: '800' }]}>{report.chillerTemp}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>NABL Lab Cert:</Text>
                  <Text style={styles.metaVal}>{report.nablAccreditation}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>FSSAI Central Lic:</Text>
                  <Text style={styles.metaVal}>{report.fssaiLicense}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Chief Dairy Chemist:</Text>
                  <Text style={styles.metaVal}>{report.technologist}</Text>
                </View>
              </View>

              {/* Quality Standard Parameters Table */}
              <Text style={styles.tableHeading}>Test results</Text>
              <View style={styles.table}>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.th, { flex: 2 }]}>Test Parameter</Text>
                  <Text style={[styles.th, { flex: 1.2, textAlign: 'right' }]}>Result</Text>
                  <Text style={[styles.th, { flex: 1.2, textAlign: 'right' }]}>Benchmark</Text>
                </View>

                {report.parameters.map((p, idx) => (
                  <View key={idx} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.paramName}>{p.test}</Text>
                    </View>
                    <View style={{ flex: 1.2, alignItems: 'flex-end' }}>
                      <Text style={styles.paramVal}>{p.value}</Text>
                      <Text style={styles.paramPassed}>{p.result}</Text>
                    </View>
                    <Text style={[styles.paramBench, { flex: 1.2, textAlign: 'right' }]}>{p.benchmark}</Text>
                  </View>
                ))}
              </View>

            </ScrollView>
          ) : (
            <View style={styles.centerContainer}>
              <Text style={styles.errorText}>Unable to load batch telemetry.</Text>
            </View>
          )}

          {/* Footer close */}
          <View style={styles.footer}>
            <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
              <Text style={styles.doneBtnText}>Close Certificate</Text>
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
    backgroundColor: Colors.scrim,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: Colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  dragPill: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceBorderStrong,
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
    paddingBottom: 14,
  },
  kicker: {
    fontSize: 9.5,
    letterSpacing: 1.1,
    fontWeight: '800',
    color: Colors.amberDark,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: -0.2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 16,
  },
  content: {
    marginTop: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  verifiedStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.pastureSoft,
    borderWidth: 1,
    borderColor: Colors.pastureBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  verifiedText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: Colors.pastureDark,
    letterSpacing: 0.8,
  },
  batchId: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  metaBox: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 8,
    marginBottom: 18,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  metaVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  tableHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.9,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  table: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    overflow: 'hidden',
    marginBottom: 16,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
  },
  th: {
    fontSize: 9.5,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceBorder,
  },
  tableRowAlt: {
    backgroundColor: Colors.canvasMuted,
  },
  paramName: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  paramVal: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  paramPassed: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.pastureDark,
  },
  paramBench: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  pledgeBox: {
    flexDirection: 'row',
    backgroundColor: Colors.pastureSoft,
    borderWidth: 1,
    borderColor: Colors.pastureBorder,
    padding: 12,
    borderRadius: 10,
    gap: 10,
    marginBottom: 20,
    alignItems: 'flex-start',
  },
  pledgeText: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.pastureDark,
    flex: 1,
    fontWeight: '500',
  },
  centerContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  errorText: {
    color: Colors.terracotta,
    fontSize: 13,
  },
  footer: {
    marginTop: 8,
  },
  doneBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.3,
  },
});
