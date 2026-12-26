// mobile/src/components/GoldCoinsModal.js
import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { api } from '../api/client';
import { money } from './Storefront';

const redemptionRules = [['Subscriptions', 'subscriptionCoins'], ['Trial deliveries', 'trialCoins'], ['Shop orders', 'shopCoins']];

export default function GoldCoinsModal({ visible, onClose, balance = 0, referralCode }) {
  const insets = useSafeAreaInsets();
  const [ledger, setLedger] = useState([]);
  const [pricing, setPricing] = useState(null);
  const [ledgerMessage, setLedgerMessage] = useState('Loading coin activity…');
  useEffect(() => {
    if (!visible) return;
    let active = true;
    api.getStoreSettings(true).then(data => {
      if (active) setPricing(data.pricing);
    }).catch(() => { if (active) setPricing(null); });
    api.getCoins().then(data => {
      if (!active) return;
      setLedger(data.ledger);
      setLedgerMessage(data.ledger.length ? '' : 'No coin activity yet.');
    }).catch(error => {
      if (!active) return;
      setLedger([]);
      setLedgerMessage(error.status === 401 ? 'Sign in to see your coin activity.' : error.message);
    });
    return () => { active = false; };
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
          {/* Drag handle */}
          <View style={styles.dragPill} />

          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Gold Coins</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={22} color={Colors.primary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Live Gold Coin Balance Medallion */}
            <View style={styles.balanceMedallion}>
              <View style={styles.coinRing}>
                <Ionicons name="medal" size={28} color={Colors.amberLight} />
              </View>
              <View style={styles.balanceInfo}>
                <Text style={styles.balanceLabel}>BALANCE</Text>
                <View style={styles.balanceRow}>
                  <Text style={styles.balanceNum}>{balance}</Text>
                  <Text style={styles.balanceUnit}>GOLD COINS</Text>
                </View>
                <Text style={styles.balanceEquiv}>1 coin = ₹1 off at checkout</Text>
              </View>
            </View>

            <Text style={styles.sectionHeading}>Coin activity</Text>
            {ledgerMessage ? <Text style={styles.ruleDesc}>{ledgerMessage}</Text> : ledger.map(entry => (
              <View key={entry.id} style={styles.ruleCard}>
                <View style={styles.ruleText}>
                  <Text style={styles.ruleTitle}>{entry.reason}</Text>
                  <Text style={styles.ruleDesc}>{entry.date}</Text>
                </View>
                <Text style={styles.ruleTitle}>{entry.amount > 0 ? '+' : ''}{entry.amount}</Text>
              </View>
            ))}
            {referralCode ? <Text style={styles.ruleDesc}>Your referral code is {referralCode}.</Text> : null}

            {/* Redemption Guidelines */}
            <Text style={styles.sectionHeading}>TRANSPARENT REDEMPTION RULES</Text>
            <View style={styles.guidelinesBox}>
              {pricing ? redemptionRules.map(([label, key]) => <View key={key} style={styles.guideRow}>
                <Ionicons name="checkmark-circle" size={16} color={Colors.pastureDark} />
                <Text style={styles.guideText}><Text style={{ fontWeight: '800' }}>{label}:</Text>{' '}
                  {pricing[key] ? `Redeem up to ${pricing[key]} coins (${money(pricing[key])} off).` : 'Coin redemption is unavailable.'}</Text>
              </View>) : null}
              <View style={styles.guideRow}>
                <Ionicons name="checkmark-circle" size={16} color={Colors.pastureDark} />
                <Text style={styles.guideText}><Text style={{ fontWeight: '800' }}>No Expiry:</Text> Founding Member coins never expire so long as your account remains active.</Text>
              </View>
            </View>
          </ScrollView>

          {/* Close button */}
          <View style={styles.footer}>
            <TouchableOpacity onPress={onClose} style={styles.doneBtn} activeOpacity={0.85}>
              <Text style={styles.doneBtnText}>Understood</Text>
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
    maxHeight: '88%',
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
  balanceMedallion: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 20,
    elevation: 3,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  coinRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.goldWash,
    borderWidth: 1.5,
    borderColor: Colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceInfo: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 9,
    letterSpacing: 1,
    fontWeight: '800',
    color: Colors.amberLight,
    textTransform: 'uppercase',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 2,
  },
  balanceNum: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textLight,
    fontVariant: ['tabular-nums'],
  },
  balanceUnit: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.amberLight,
    letterSpacing: 0.8,
  },
  balanceEquiv: {
    fontSize: 11,
    color: Colors.textLightMuted,
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.9,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  rulesList: {
    gap: 10,
    marginBottom: 20,
  },
  ruleCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  ruleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: {
    flex: 1,
  },
  ruleTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 3,
  },
  ruleDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  guidelinesBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  guideText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: Colors.textSecondary,
    flex: 1,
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
