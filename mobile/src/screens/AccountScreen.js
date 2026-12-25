// mobile/src/screens/AccountScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  TextInput,
} from 'react-native';
import { Alert } from '../utils/alerts';
import { router } from 'expo-router';
import { ScreenHeader, StoreButton, displayFont } from '../components/Storefront';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { api } from '../api/client';
import { useProfileField } from '../utils/useProfileField';
import { useAuth } from '../context/AuthContext';
import GoldCoinsModal from '../components/GoldCoinsModal';
import { useFamilyMode } from '../components/FamilyShopping';
import PrivacyLinks from '../components/PrivacyLinks';
import DeliveryWindows, { useDeliveryWindows } from '../components/DeliveryWindows';
import { referralOffer, shareReferral } from '../utils/referrals';

export default function AccountScreen() {
  const { user, profile, coins, isAuthenticated, logout, refreshUser, authStatus, canOrder } = useAuth();

  const switchToFamily = useFamilyMode();
  const demo = authStatus?.mode === 'demo';
  const isAdmin = demo || profile?.role === 'admin';
  const isStaff = isAdmin || profile?.role === 'courier';
  const referralCode = profile?.referralCode;
  const [pincode, setPincode] = useProfileField(profile, 'pincode', '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showGoldModal, setShowGoldModal] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState('');

  // Form states
  const [deliverySlot, setDeliverySlot] = useProfileField(profile, 'deliverySlot', 'dawn');
  const windows = useDeliveryWindows(deliverySlot);
  const [bottlePref, setBottlePref] = useProfileField(profile, 'bottlePref', 'glass');
  const [silentDrop, setSilentDrop] = useProfileField(profile, 'silentDrop', false);
  const [address, setAddress] = useProfileField(profile, 'address', '');
  const [phone, setPhone] = useProfileField(profile, 'phone', '');

  const handleSavePreferences = async () => {
    if (saving || !windows.selected) return;
    setFeedback(null);
    setSaving(true);
    try {
      const res = await api.updateCustomer({
        deliverySlot: windows.selected.id,
        bottlePref,
        silentDrop,
        address,
        pincode,
        phone
      });
      if (res.success) {
        await refreshUser();
        setFeedback({ text: 'Delivery preferences saved.' });
      }
    } catch (err) {
      setFeedback({ error: true, text: err.message || 'Could not update your preferences.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateReferral = async () => {
    try {
      const res = await api.simulateReferral();
      if (res.success) {
        Alert.alert('Referral Simulation Active', res.message);
        refreshUser();
      }
    } catch (err) {
      Alert.alert('Notice', err.message || 'Simulation error');
    }
  };

  const handleResetData = async () => {
    Alert.alert(
      'Reset Demo Prototype',
      'This will reset all orders, subscriptions, and ledger entries back to the clean seed estate baseline.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Database',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await api.resetData();
              Alert.alert('Reset Complete', res.message);
              refreshUser();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Your account" subtitle="Delivery preferences and rewards"
        onBack={() => router.canGoBack() ? router.back() : router.navigate('/')}
        action={isAuthenticated ? <TouchableOpacity
          style={styles.authActionBtn}
          accessibilityRole="button"
          onPress={() => Alert.alert('Sign out', 'Sign out of this device?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => logout().catch(err => Alert.alert('Sign out', err.message)) }
          ])}
        >
          <Ionicons name="log-out-outline" size={18} color={Colors.primary} />
          <Text style={styles.authActionText}>Sign out</Text>
        </TouchableOpacity> : null} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {!canOrder ? (
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Sign in to MilkBee</Text>
            <Text style={styles.cardDesc}>Manage deliveries, preferences, and Gold Coins.</Text>
            <TouchableOpacity style={styles.saveBtn} onPress={() => router.navigate('/auth')}>
              <Text style={styles.saveBtnText}>Sign in or create an account</Text>
            </TouchableOpacity>
          </View>
        ) : <>
        <View style={styles.memberCard}>
          <Text style={styles.memberName}>{profile?.name || user?.user_metadata?.full_name || 'MilkBee Member'}</Text>
          <Text style={styles.memberEmail}>{profile?.email || user?.email || ''}</Text>

          <View style={styles.cardDivider} />

          <View style={styles.coinBalanceRow}>
            <View>
              <Text style={styles.coinKicker}>Gold Coins</Text>
              <Text style={styles.coinNum}>{coins}</Text>
            </View>
            <TouchableOpacity
              style={styles.ledgerInfoBtn}
              onPress={() => setShowGoldModal(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.ledgerInfoBtnText}>View history</Text>
              <Ionicons name="arrow-forward" size={12} color={Colors.white} />
            </TouchableOpacity>
          </View>

        </View>

        {/* Referral Sharing Banner */}
        {referralCode ? <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="people" size={18} color={Colors.amberDark} />
            <Text style={styles.cardHeading}>Refer a friend</Text>
          </View>
          <Text style={styles.cardDesc}>
            {referralOffer(windows.referral)}
          </Text>

          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Referral code</Text>
            <Text style={styles.codeVal}>{referralCode}</Text>
          </View>

          <TouchableOpacity style={styles.simBtn} onPress={() => shareReferral(referralCode, setReferralFeedback)}>
            <Text style={styles.simBtnText}>Share referral link</Text>
          </TouchableOpacity>
          {referralFeedback ? <Text selectable accessibilityLiveRegion="polite" style={styles.feedback}>{referralFeedback}</Text> : null}
          {demo && <TouchableOpacity style={styles.simBtn} onPress={handleSimulateReferral}>
            <Text style={styles.simBtnText}>Try a demo referral reward</Text>
          </TouchableOpacity>}
        </View> : null}

        {/* Delivery Preferences Form */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Ionicons name="location-outline" size={19} color={Colors.primary} />
            <Text accessibilityRole="header" style={styles.cardHeading}>Delivery preferences</Text>
          </View>

          {/* Delivery Window */}
          <Text style={styles.fieldLabel}>PREFERRED MORNING WINDOW</Text>
          <DeliveryWindows windows={windows} onChange={setDeliverySlot} disabled={saving || !windows.selected || !!windows.error} />

          {/* Bottle Packaging */}
          <Text style={[styles.fieldLabel, { marginTop: 14 }]}>CONTAINER PREFERENCE</Text>
          <View style={styles.slotRow}>
            <TouchableOpacity
              style={[styles.slotBtn, bottlePref === 'glass' && styles.slotBtnActive]}
              onPress={() => setBottlePref('glass')}
              activeOpacity={0.8}
            >
              <Text style={[styles.slotBtnText, bottlePref === 'glass' && styles.slotBtnTextActive]}>
                Amber Glass Bottle
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.slotBtn, bottlePref === 'pouch' && styles.slotBtnActive]}
              onPress={() => setBottlePref('pouch')}
              activeOpacity={0.8}
            >
              <Text style={[styles.slotBtnText, bottlePref === 'pouch' && styles.slotBtnTextActive]}>
                Sterile Eco Pouch
              </Text>
            </TouchableOpacity>
          </View>

          {/* Silent Drop Switch */}
          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.switchTitle}>Silent Porch Drop</Text>
              <Text style={styles.switchDesc}>Do not ring doorbell before 07:00 AM. Pilot will quietly place crate on porch.</Text>
            </View>
            <Switch
              value={silentDrop}
              onValueChange={setSilentDrop}
              trackColor={{ false: Colors.surfaceBorder, true: Colors.pasture }}
              thumbColor={Colors.white}
            />
          </View>

          {/* Contact & Address */}
          <Text style={[styles.fieldLabel, { marginTop: 14 }]}>SAVED ADDRESS</Text>
          <TextInput
            style={[styles.input, { minHeight: 50 }]}
            value={address}
            onChangeText={setAddress}
            multiline
            accessibilityLabel="Saved address"
            placeholderTextColor={Colors.textMuted}
          />

          <Text style={[styles.fieldLabel, { marginTop: 12 }]}>REGISTERED MOBILE</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            accessibilityLabel="Registered mobile"
            placeholderTextColor={Colors.textMuted}
          />
          <Text style={styles.fieldLabel}>PIN CODE</Text>
          <TextInput style={styles.input} value={pincode} onChangeText={setPincode}
            keyboardType="number-pad" maxLength={6} accessibilityLabel="PIN code" />


          {feedback ? <Text accessibilityLiveRegion="polite" accessibilityRole={feedback.error ? 'alert' : undefined}
            style={[styles.feedback, feedback.error && styles.feedbackError]}>{feedback.text}</Text> : null}
          <StoreButton label={saving ? 'Saving…' : 'Save preferences'} icon="checkmark" disabled={saving || !windows.selected || !!windows.error}
            onPress={handleSavePreferences} style={styles.savePreferences} />
        </View>

        {/* Operations */}
        {isStaff ? <View style={styles.card}>
          <Text style={styles.cardHeading}>Operations</Text>

          <View style={styles.opsButtonsRow}>
            {isAdmin ? <TouchableOpacity
              style={styles.opsBtn}
              onPress={() => router.navigate('/admin')}
              activeOpacity={0.8}
            >
              <Ionicons name="speedometer" size={16} color={Colors.primary} />
              <Text style={styles.opsBtnText}>Admin workspace</Text>
            </TouchableOpacity> : null}

            <TouchableOpacity
              style={styles.opsBtn}
              onPress={() => router.navigate('/courier')}
              activeOpacity={0.8}
            >
              <Ionicons name="navigate" size={16} color={Colors.primary} />
              <Text style={styles.opsBtnText}>Courier route</Text>
            </TouchableOpacity>
          </View>
        </View> : null}

        {/* Demo controls */}
        {demo ? <TouchableOpacity
          style={styles.resetBtn}
          onPress={handleResetData}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={16} color={Colors.terracotta} />
          <Text style={styles.resetBtnText}>Reset local demo</Text>
        </TouchableOpacity> : null}
        </>}

        <PrivacyLinks includeDeletion />
        <StoreButton label="Family shopping list" icon="list-outline" onPress={() =>
          Alert.alert('Open family mode?', 'This signs you out and opens the offline shopping list. An adult must switch back to place orders.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open list', onPress: async () => {
              try {
                if (isAuthenticated) await logout();
                await switchToFamily();
              } catch (err) { Alert.alert('Sign out', err.message); }
            } }
          ])} />
        <View style={{ height: 40 }} />
      </ScrollView>

      <GoldCoinsModal
        visible={showGoldModal}
        onClose={() => setShowGoldModal(false)}
        balance={coins}
        referralCode={referralCode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  feedback: { padding: 10, marginTop: 10, color: Colors.primary, backgroundColor: Colors.pastureSoft, borderRadius: 9 },
  feedbackError: { color: Colors.terracottaDark, backgroundColor: Colors.terracottaSoft },
  savePreferences: { marginTop: 12 },
  container: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  authActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    borderRadius: 14,
  },
  authActionText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 24,
  },
  memberCard: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1.2,
    borderColor: Colors.amber,
    marginBottom: 16,
    elevation: 4,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  memberName: {
    fontFamily: displayFont,
    fontSize: 24,
    fontWeight: '800',
    color: Colors.textLight,
    letterSpacing: -0.3,
  },
  memberEmail: {
    fontSize: 11,
    color: Colors.amberLight,
    marginTop: 2,
    fontWeight: '600',
  },
  cardDivider: {
    height: 1,
    backgroundColor: Colors.goldLine,
    marginVertical: 14,
  },
  coinBalanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coinKicker: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.amberLight,
    letterSpacing: 1,
  },
  coinNum: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textLight,
    fontVariant: ['tabular-nums'],
  },
  ledgerInfoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.goldWash,
    borderWidth: 1,
    borderColor: Colors.goldLine,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  ledgerInfoBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.white,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cardHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: -0.2,
  },
  cardDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  codeBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginBottom: 10,
  },
  codeLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1,
  },
  codeVal: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  simBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingVertical: 10,
    borderRadius: 8,
  },
  simBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },
  fieldLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  slotRow: {
    flexDirection: 'row',
    gap: 8,
  },
  slotBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1.2,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  slotBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  slotBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  slotBtnTextActive: {
    color: Colors.white,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceBorder,
  },
  switchTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: Colors.primary,
  },
  switchDesc: {
    fontSize: 10.5,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 14,
  },
  input: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.primary,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  opsButtonsRow: {
    gap: 8,
  },
  opsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderRadius: 8,
    padding: 12,
  },
  opsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.terracottaBorder,
    backgroundColor: Colors.terracottaSoft,
    marginBottom: 20,
  },
  resetBtnText: {
    color: Colors.terracotta,
    fontWeight: '800',
    fontSize: 12,
  },
});
