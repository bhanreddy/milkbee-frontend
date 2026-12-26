// mobile/src/screens/AuthScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator
} from 'react-native';
import FormInput, { fieldSurface } from '../components/FormInput';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '../components/Storefront';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import PrivacyLinks from '../components/PrivacyLinks';
import DeliveryWindows, { useDeliveryWindows } from '../components/DeliveryWindows';

import { staffDestination as validateStaffDestination } from '../components/StaffScreen';

export default function AuthScreen() {
  const params = useLocalSearchParams();
  const { login, register } = useAuth();
  const staffDestination = validateStaffDestination(params.next);
  const [isRegisterMode, setIsRegisterMode] = useState(!staffDestination && params.register === 'true');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Jadcherla');
  const [pincode, setPincode] = useState('');
  const [referralCode, setReferralCode] = useState(typeof params.ref === 'string' ? params.ref.slice(0, 80) : '');
  const [deliverySlot, setDeliverySlot] = useState('');
  const windows = useDeliveryWindows(deliverySlot);

  const handleSubmit = async () => {
    setErrorMessage('');
    setSuccessMessage('');

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegisterMode) {
        if (!fullName.trim() || !phone.trim()) {
          setErrorMessage('Please provide your full name and 10-digit mobile number.');
          setSubmitting(false);
          return;
        }

        const res = await register({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          deliverySlot: windows.selected?.id,
          referralCode: referralCode.trim()
        });

        if (res.confirmationRequired) {
          setIsRegisterMode(false);
          setSuccessMessage(res.message || 'Account created! Please sign in with your credentials.');
        } else {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.navigate('/');
          }
        }
      } else {
        const result = await login(email.trim(), password);
        const role = result.profile?.role;
        if (role === 'admin' || role === 'courier') {
          const courierDestination = staffDestination?.split('?')[0] === '/courier' ? staffDestination : '/courier';
          router.replace(role === 'admin' ? staffDestination || '/admin' : courierDestination);
        } else if (staffDestination) {
          router.replace(staffDestination);
        } else if (router.canGoBack()) {
          router.back();
        } else {
          router.navigate('/');
        }
      }
    } catch (err) {
      const raw = err.message || '';
      if (/failed to fetch|network request failed|load failed|aborted/i.test(raw)) {
        setErrorMessage('Cannot reach MilkBee. Check that the server is running and try again.');
      } else if (raw.toLowerCase().includes('invalid login credentials')) {
        setErrorMessage('The email or password is incorrect.');
      } else {
        setErrorMessage(raw || 'Unable to authenticate. Please check your connection and credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={isRegisterMode ? 'Create your account' : staffDestination ? 'Staff sign in' : 'Sign in to MilkBee'}
        subtitle={staffDestination ? 'Access your MilkBee workspace' : 'Manage your orders, plans and rewards'}
        onBack={() => router.canGoBack() ? router.back() : router.replace('/')} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Mode Switcher Tabs */}
        {!staffDestination ? <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, !isRegisterMode && styles.tabActive]}
            onPress={() => {
              setIsRegisterMode(false);
              setErrorMessage('');
              setSuccessMessage('');
            }}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, !isRegisterMode && styles.tabTextActive]}>
              Sign In
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, isRegisterMode && styles.tabActive]}
            onPress={() => {
              setIsRegisterMode(true);
              setErrorMessage('');
              setSuccessMessage('');
            }}
            activeOpacity={0.8}
          >
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>+50 COINS</Text>
            </View>
            <Text style={[styles.tabText, isRegisterMode && styles.tabTextActive]}>
              Create account
            </Text>
          </TouchableOpacity>
        </View> : null}

        {/* Form Container */}
        <View style={styles.formCard}>
          {/* Error Banner */}
          {errorMessage ? (
            <View style={[styles.statusBanner, styles.errorBanner]}>
              <Ionicons name="alert-circle" size={18} color={Colors.terracotta} style={{ marginTop: 1 }} />
              <Text accessibilityRole="alert" style={[styles.statusText, styles.errorText]}>{errorMessage}</Text>
              <TouchableOpacity onPress={() => setErrorMessage('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={16} color={Colors.terracotta} />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Success Banner */}
          {successMessage ? (
            <View style={styles.statusBanner}>
              <Ionicons name="checkmark-circle" size={18} color={Colors.pastureDark} style={{ marginTop: 1 }} />
              <Text accessibilityLiveRegion="polite" style={styles.statusText}>{successMessage}</Text>
              <TouchableOpacity onPress={() => setSuccessMessage('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close" size={16} color={Colors.pastureDark} />
              </TouchableOpacity>
            </View>
          ) : null}

          {isRegisterMode && (
            <View style={styles.bonusCallout}>
              <Ionicons name="medal" size={20} color={Colors.amber} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bonusTitle}>50 welcome coins</Text>
                <Text style={styles.bonusDesc}>
                  Use your welcome coins for discounts on future deliveries.
                </Text>
              </View>
            </View>
          )}

          {/* Email */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>EMAIL ADDRESS</Text>
            <FormInput
              style={styles.input}
              accessibilityLabel="Email address"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder="e.g. aditi@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          {/* Password */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={styles.passwordRow}>
              <FormInput
                embedded
                style={[styles.input, styles.passwordInput]}
                accessibilityLabel="Password"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="••••••••••••"
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword(prev => !prev)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>

          {isRegisterMode && (
            <>
              {/* Full Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>FULL NAME</Text>
                <FormInput
                  style={styles.input}
                  accessibilityLabel="Full name"
                  value={fullName}
                  onChangeText={(text) => {
                    setFullName(text);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="e.g. Aditi Sharma"
                />
              </View>

              {/* Mobile Phone */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>10-DIGIT MOBILE NUMBER</Text>
                <FormInput
                  style={styles.input}
                  accessibilityLabel="10-digit mobile number"
                  value={phone}
                  onChangeText={(text) => {
                    setPhone(text);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="9849012345"
                  keyboardType="phone-pad"
                />
              </View>

              {/* Doorstep Address */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>DOORSTEP DELIVERY ADDRESS</Text>
                <FormInput
                  style={[styles.input, styles.addressInput]}
                  accessibilityLabel="Doorstep delivery address"
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Villa / Flat number, Community name"
                  multiline
                />
              </View>

              {/* City & Pincode */}
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.label}>CITY</Text>
                  <FormInput
                    style={styles.input}
                    accessibilityLabel="City"
                    value={city}
                    onChangeText={setCity}
                    placeholder="Jadcherla"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>PINCODE</Text>
                  <FormInput
                    style={styles.input}
                    accessibilityLabel="PIN code"
                    value={pincode}
                    onChangeText={setPincode}
                    placeholder="509301"
                    keyboardType="number-pad"
                  />
                </View>
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>REFERRAL CODE (OPTIONAL)</Text>
                <FormInput style={styles.input} accessibilityLabel="Referral code (optional)"
                  value={referralCode} onChangeText={setReferralCode}
                  autoCapitalize="characters" maxLength={80} placeholder="Referral code" />
              </View>

              {/* Delivery Window */}
              <Text style={styles.label}>PREFERRED MORNING WINDOW</Text>
              <DeliveryWindows windows={windows} onChange={setDeliverySlot} disabled={submitting} />
            </>
          )}

          <PrivacyLinks />
          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={submitting || (isRegisterMode && (!windows.selected || !!windows.error))}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <>
                <Text style={styles.submitBtnText}>
                  {isRegisterMode ? 'Claim Founding Membership (+50 Coins)' : 'Sign In to Account'}
                </Text>
                <Ionicons name="arrow-forward" size={16} color={Colors.white} />
              </>
            )}
          </TouchableOpacity>

        </View>

        {/* Footer Guarantee */}
        <View style={styles.footerNote}>
          <Text style={styles.footerText}>MilkBee · Single-Origin Raw Estate Dairy</Text>
          <Text style={styles.footerSub}>Doorstep cold delivery in Jadcherla</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 40,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
    position: 'relative',
  },
  tabActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.white,
  },
  tabBadge: {
    position: 'absolute',
    top: -6,
    right: 8,
    backgroundColor: Colors.amberLight,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tabBadgeText: {
    fontSize: 7.5,
    fontWeight: '800',
    color: Colors.primaryDark,
    letterSpacing: 0.5,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.pastureSoft,
    borderWidth: 1,
    borderColor: Colors.pastureBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  statusText: {
    fontSize: 14,
    color: Colors.pastureDark,
    fontWeight: '700',
    flex: 1,
  },
  errorBanner: {
    backgroundColor: Colors.terracottaSoft,
    borderColor: Colors.terracottaBorder,
  },
  errorText: {
    color: Colors.terracottaDark,
  },
  formCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    padding: 18,
    marginBottom: 16,
    elevation: 2,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  bonusCallout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: Colors.amberSoft,
    borderRadius: 10,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
  },
  bonusTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: Colors.amberDark,
    marginBottom: 2,
  },
  bonusDesc: {
    fontSize: 11,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    letterSpacing: 0.6,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
  },
  addressInput: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  passwordRow: {
    ...fieldSurface,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
  },
  eyeBtn: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  footerNote: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  footerText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  footerSub: {
    fontSize: 9.5,
    color: Colors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
});
