import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../api/client';
import { useDeliveryWindows } from '../components/DeliveryWindows';
import { PlanButton, SubscriptionDelivery, SubscriptionSetup, SubscriptionSummary } from '../components/SubscriptionForm';
import { StoreTabHeader, deliveryLabel, money } from '../components/Storefront';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';
import { addDeliveryDays, deliveryDate } from '../utils/dates';
import { motionRange, useEntrance, useHomeMotion } from '../utils/homeMotion';
import { useProfileField } from '../utils/useProfileField';

const steps = ['Plan & milk', 'Delivery'];
const maximumWidth = 1080;
const roundMoney = amount => Math.round(amount * 100) / 100;

function validDate(value, earliest) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < earliest) return false;
  const time = new Date(value + 'T12:00:00Z');
  return Number.isFinite(time.getTime()) && time.toISOString().slice(0, 10) === value;
}

function PlanProgress({ step, onBack, disabled }) {
  const type = useHomeType();
  return <View style={styles.steps}>
    {steps.map((label, index) => {
      const active = index === step;
      const done = index < step;
      const content = <>
        <View style={[styles.stepMark, (active || done) && styles.stepMarkActive]}>
          {done ? <Ionicons name="checkmark" size={15} color={C.onForest} accessible={false} />
            : <Text style={[styles.stepNumber, type.strong, active && styles.stepNumberActive]}>{index + 1}</Text>}
        </View>
        <Text style={[styles.stepLabel, type.strong, (active || done) && styles.stepLabelActive]}>{label}</Text>
      </>;
      return done ? <Pressable key={label} accessibilityRole="button" accessibilityLabel="Edit plan and milk"
        accessibilityState={{ disabled }} disabled={disabled} onPress={onBack}
        style={({ pressed }) => [styles.step, styles.stepDone, pressed && styles.pressed]}>{content}</Pressable>
        : <View key={label} aria-current={active ? 'step' : undefined} style={[styles.step, active && styles.stepCurrent]}>{content}</View>;
    })}
  </View>;
}

function BookingFeedback({ children }) {
  const type = useHomeType();
  return <Text accessibilityRole="alert" style={[styles.feedback, type.body]}>{children}</Text>;
}

export default function SubscriptionsScreen() {
  const { selection, product, plan, quantity } = useLocalSearchParams();
  return <SubscriptionBuilder key={JSON.stringify([selection, product, plan, quantity])}
    initialProduct={typeof product === 'string' ? product : null}
    initialPlan={typeof plan === 'string' ? plan : null} initialQuantity={Number(quantity)} />;
}

function SubscriptionBuilder({ initialProduct, initialPlan, initialQuantity }) {
  const type = useHomeType();
  const motion = useHomeMotion();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const usableWidth = Math.min(maximumWidth, width - insets.left - insets.right) / fontScale;
  const wide = usableWidth >= 840;
  const small = usableWidth < 355;
  const compact = usableWidth < 290;
  const twoColumns = usableWidth >= 310;
  const { profile, coins, refreshUser, canOrder, loading: accountLoading } = useAuth();
  const [requestedProduct, setProduct] = useState(initialProduct);
  const [requestedPlan, setPlan] = useState(initialPlan);
  const [quantity, setQuantity] = useState(initialQuantity >= 0.5 && initialQuantity <= 5 && Number.isInteger(initialQuantity * 2) ? initialQuantity : 1);
  const [step, setStep] = useState(0);
  const [date, setDate] = useState(null);
  const [customDate, setCustomDate] = useState(false);
  const [redeemCoins, setRedeemCoins] = useState(false);
  const [slot, setSlot] = useProfileField(profile, 'deliverySlot', '');
  const windows = useDeliveryWindows(slot);
  const [bottle, setBottle] = useProfileField(profile, 'bottlePref', 'glass');
  const [name, setName] = useProfileField(profile, 'name', '');
  const [address, setAddress] = useProfileField(profile, 'address', '');
  const [city, setCity] = useProfileField(profile, 'city', '');
  const [phone, setPhone] = useProfileField(profile, 'phone', '');
  const [pin, setPin] = useProfileField(profile, 'pincode', '');
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [bookingError, setBookingError] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const sequence = useRef(0);
  const orderPending = useRef(false);
  const scroll = useRef(null);
  const addressPosition = useRef(0);
  const heading = useRef(null);
  const moveFocus = useRef(false);
  const loadCatalog = useCallback(async () => {
    const request = ++sequence.current;
    setCatalogError('');
    try {
      const [products, plans] = await Promise.all([api.getProducts(true), api.getSubscriptionPlans(true)]);
      if (request === sequence.current) setCatalog({ products: products.list, plans: plans.plans });
    } catch (error) {
      if (request === sequence.current) setCatalogError(error.message);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void loadCatalog();
    return () => { sequence.current++; };
  }, [loadCatalog]));
  useEffect(() => {
    if (Platform.OS !== 'web' || !moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus?.({ preventScroll: true });
  }, [step, receipt]);

  const product = catalog?.products.find(item => item.id === requestedProduct) ?? catalog?.products[0];
  const model = catalog?.plans.find(item => item.id === requestedPlan) ?? catalog?.plans[0];
  const canConfigure = Boolean(model && product && !catalogError);
  const tomorrow = deliveryDate(1);
  const startDate = date ?? tomorrow;
  const firstDelivery = model && validDate(startDate, tomorrow)
    ? Array.from({ length: 7 }, (_, index) => addDeliveryDays(startDate, index))
      .find(value => model.weekdays.includes(new Date(value + 'T12:00:00Z').getUTCDay())) : null;
  const dateError = firstDelivery ? '' : 'Choose a valid start date from tomorrow onwards.';
  const nameError = name.trim() ? '' : 'Enter the recipient’s name.';
  const addressError = address.trim() ? '' : 'Enter the delivery address.';
  const cityError = city.trim() ? '' : 'Enter the city.';
  const pinError = /^[1-9]\d{5}$/.test(pin.trim()) ? '' : 'Enter a 6-digit PIN code starting with 1–9.';
  const phoneError = /^[6-9]\d{9}$/.test(phone.trim()) ? '' : 'Enter a valid 10-digit mobile number.';
  const coinBalance = Math.max(0, coins ?? 0);
  const coinLimit = windows.pricing?.subscriptionCoins ?? 0;
  const subtotal = roundMoney((model?.pricePerLitre ?? product?.price ?? 0) * quantity * (model?.deliveryCount ?? 0));
  const discount = redeemCoins && canOrder ? roundMoney(Math.min(subtotal, coinBalance, coinLimit)) : 0;
  const total = roundMoney(subtotal - discount);
  const deliveryStep = step === 1;
  const feedback = bookingError ? <BookingFeedback>{bookingError}</BookingFeedback> : null;
  const fields = [
    { label: 'Recipient name', value: name, onChangeText: setName, autoComplete: 'name', error: attempted && nameError },
    { label: 'Mobile number', value: phone, onChangeText: setPhone, autoComplete: 'tel', keyboardType: 'phone-pad', maxLength: 10, error: attempted && phoneError },
    { label: 'Street address', value: address, onChangeText: setAddress, autoComplete: 'address-line1', multiline: true, maxLength: 300, fullWidth: true, error: attempted && addressError },
    { label: 'City', value: city, onChangeText: setCity, autoComplete: 'address-level2', error: attempted && cityError },
    { label: 'PIN code', value: pin, onChangeText: value => { setPin(value); setBookingError(''); }, autoComplete: 'postal-code', keyboardType: 'number-pad', maxLength: 6, error: attempted && pinError }
  ];

  function openStep(nextStep) {
    if (orderPending.current) return;
    moveFocus.current = true;
    setBookingError('');
    setStep(nextStep);
  }

  function updateStartDate(value, custom) {
    setDate(value);
    setCustomDate(custom);
  }

  async function book() {
    if (orderPending.current || !canConfigure) return;
    if (!canOrder) return router.navigate('/auth');
    if (!windows.selected || windows.error) return;
    setAttempted(true);
    setBookingError('');
    if (dateError || nameError || phoneError || addressError || cityError || pinError) {
      scroll.current?.scrollTo({ y: dateError ? 0 : Math.max(0, addressPosition.current - 10), animated: motion });
      return;
    }
    Keyboard.dismiss();
    orderPending.current = true;
    setSubmitting(true);
    try {
      const result = await api.createSubscription({ product: product.id, plan: model.id, quantity, startDate,
        days: model.days, frequency: model.frequency, expectedSubtotal: subtotal, expectedDiscount: discount,
        deliverySlot: windows.selected.id, bottlePref: bottle, name, address, city, phone, pincode: pin, redeemCoins: discount > 0 });
      if (result.success) {
        const subscription = result.subscription;
        moveFocus.current = true;
        setReceipt({ date: subscription.firstDeliveryDate || subscription.startDate, name: subscription.planName || model.name,
          milk: product.name, quantity, total: subscription.total });
        void refreshUser().catch(() => {});
      }
    } catch (error) {
      if (error.status === 409) {
        await Promise.all([loadCatalog(), windows.retry(), refreshUser().catch(() => {})]);
        setStep(0);
      }
      setBookingError(error.message || 'Could not schedule the subscription. Try again.');
    } finally {
      orderPending.current = false;
      setSubmitting(false);
    }
  }

  function startAnother() {
    moveFocus.current = true;
    setReceipt(null);
    setAttempted(false);
    setRedeemCoins(false);
    setDate(null);
    setCustomDate(false);
    setStep(0);
  }

  const bookingLabel = submitting ? 'Booking…' : canOrder ? 'Confirm subscription' : 'Sign in to book';
  const action = deliveryStep ? {
    label: small && !submitting && canOrder ? 'Confirm plan' : bookingLabel, accessibilityLabel: bookingLabel,
    icon: 'arrow-forward', onPress: book,
    disabled: submitting || accountLoading || (canOrder && (!windows.selected || !!windows.error))
  } : { label: small ? 'Continue' : 'Continue to delivery', accessibilityLabel: 'Continue to delivery',
    icon: 'arrow-forward', onPress: () => openStep(1) };
  const summary = canConfigure ? { model, product, quantity, subtotal, discount, total,
    firstDelivery: deliveryStep ? firstDelivery : null, slot: deliveryStep && !windows.error ? windows.selected : null } : null;

  return <KeyboardAvoidingView style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    {focused ? <StatusBar style="light" /> : null}
    <StoreTabHeader insets={insets} topGap={6}>
      <View style={styles.headerInner}>
        <View style={styles.headerIcon}><Ionicons name="calendar-outline" size={21} color={C.forest} accessible={false} /></View>
        <Text accessibilityRole="header" style={[styles.title, type.display]}>Milk plans</Text>
      </View>
      {!receipt && canConfigure ? <PlanProgress step={step} disabled={submitting} onBack={() => openStep(0)} /> : null}
    </StoreTabHeader>
    {receipt ? <ScrollView contentContainerStyle={styles.receiptBody}>
      <View style={styles.receiptCard}>
        <View style={styles.receiptIcon}><Ionicons name="checkmark-circle" size={38} color={C.forest} accessible={false} /></View>
        <Text ref={heading} tabIndex={-1} accessibilityRole="header" style={[styles.receiptTitle, type.display]}>Subscription confirmed</Text>
        <Text style={[styles.receiptText, type.strong]}>{receipt.name} · {receipt.quantity} L per delivery</Text>
        <Text style={[styles.receiptText, type.body]}>{receipt.milk}</Text>
        <View style={styles.receiptDetails}>
          <Text style={[styles.receiptText, type.body]}>First delivery · {deliveryLabel(receipt.date)}</Text>
          <Text style={[styles.receiptTotal, type.display]}>{money(receipt.total)}</Text>
        </View>
        <PlanButton label="View deliveries" icon="arrow-forward"
          onPress={() => router.navigate({ pathname: '/deliveries', params: { deliveryDate: receipt.date } })} />
        <PlanButton label="Make another booking" secondary onPress={startAnother} />
      </View>
    </ScrollView> : canConfigure ? <>
      <View style={[styles.workspace, wide && styles.workspaceWide]}>
        <ScrollView key={step} ref={scroll} style={wide ? styles.formWide : styles.form}
          contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <PlanStage motion={motion}>
            {deliveryStep ? <>
              <SubscriptionDelivery headingRef={heading}
                timing={{ tomorrow, date: startDate, firstDelivery, updateDate: updateStartDate,
                  customDate, toggleCustomDate: () => setCustomDate(value => !value), error: attempted && dateError }}
                windows={windows} changeSlot={setSlot} bottlePref={bottle} changeBottle={setBottle} canOrder={canOrder}
                fields={fields} markAddressPosition={event => { addressPosition.current = event.nativeEvent.layout.y; }}
                coinBalance={coinBalance} coinLimit={coinLimit} coinDiscount={discount} redeemCoins={redeemCoins} changeCoins={setRedeemCoins}
                disabled={submitting} compact={compact} twoColumns={twoColumns} />
              {!wide ? <SubscriptionSummary {...summary} /> : null}
            </> : <SubscriptionSetup plans={catalog.plans} model={model} selectPlan={setPlan} products={catalog.products}
              product={product} selectMilk={setProduct} quantity={quantity}
              changeQuantity={delta => setQuantity(value => Math.max(0.5, Math.min(5, value + delta)))}
              headingRef={heading} twoColumns={twoColumns} compact={compact} small={small} motion={motion} />}
          </PlanStage>
        </ScrollView>
        {wide ? <ScrollView style={styles.rail} contentContainerStyle={styles.railContent} keyboardShouldPersistTaps="handled">
          <SubscriptionSummary {...summary} action={action} feedback={feedback} />
        </ScrollView> : null}
      </View>
      {!wide ? <View style={styles.footer}>
        {feedback}
        <View style={[styles.footerInner, compact && styles.footerStack]}>
          <View style={styles.footerPrice} accessibilityLiveRegion="polite">
            <Text style={[styles.footerLabel, type.strong]}>Plan total</Text>
            <Text style={[styles.footerTotal, type.display]}>{money(total)}</Text>
          </View>
          <PlanButton {...action} style={!compact && styles.footerAction} />
        </View>
      </View> : null}
    </> : <View style={styles.statusCard}>
      {catalogError ? <>
        <Text accessibilityRole="header" style={[styles.receiptTitle, type.display]}>Plans couldn’t load</Text>
        <BookingFeedback>{catalogError}</BookingFeedback>
        <PlanButton label="Try again" secondary onPress={loadCatalog} />
      </> : catalog ? <>
        <Text accessibilityRole="header" style={[styles.receiptTitle, type.display]}>No plans available</Text>
        <Text style={[styles.receiptText, type.body]}>{model ? 'Milk is currently unavailable.' : 'Check back for available milk plans.'}</Text>
        <PlanButton label="Visit the farm shop" secondary onPress={() => router.navigate('/shop')} />
      </> : <ActivityIndicator color={C.forest} accessibilityLabel="Loading milk plans" />}
    </View>}
  </KeyboardAvoidingView>;
}

function PlanStage({ motion, children }) {
  const progress = useEntrance(motion, 260);
  return <Animated.View style={[styles.stage, { opacity: motionRange(progress, 0.75, 1),
    transform: [{ translateY: motionRange(progress, 6, 0) }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  headerInner: { width: '100%', maxWidth: maximumWidth, alignSelf: 'center', flexDirection: 'row',
    alignItems: 'center', paddingHorizontal: 14, paddingBottom: 6, gap: 9, minHeight: 48 },
  headerIcon: { borderRadius: 10, width: 39, height: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  title: { color: Colors.textLight, fontSize: 26, letterSpacing: -0.7, flexShrink: 1 },
  steps: { width: '100%', maxWidth: maximumWidth, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 14,
    paddingVertical: 7, gap: 8 },
  step: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', minHeight: 44, padding: 7,
    borderRadius: 12, gap: 7, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line },
  stepCurrent: { backgroundColor: '#EAF1E4', borderColor: '#CDDCC9' },
  stepDone: { backgroundColor: C.card },
  stepMark: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  stepMarkActive: { backgroundColor: C.forest },
  stepNumber: { color: C.muted, fontSize: 12 },
  stepNumberActive: { color: C.onForest },
  stepLabel: { color: C.muted, fontSize: 13, flexShrink: 1 },
  stepLabelActive: { color: C.forest },
  workspace: { flex: 1, width: '100%', maxWidth: maximumWidth, alignSelf: 'center' },
  workspaceWide: { flexDirection: 'row', gap: 8 },
  form: { flex: 1 },
  formWide: { flex: 1, minWidth: 0 },
  scrollContent: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 20 },
  stage: { gap: 18 },
  rail: { flexGrow: 0, flexShrink: 0, flexBasis: 320, width: 320 },
  railContent: { paddingTop: 13, paddingRight: 14, paddingBottom: 20 },
  footer: { backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 8, gap: 6 },
  footerInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  footerStack: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  footerPrice: { flexShrink: 1 },
  footerLabel: { color: C.muted, fontSize: 12 },
  footerTotal: { color: C.forest, fontSize: 25, letterSpacing: -0.5 },
  footerAction: { flexBasis: '58%', flexShrink: 1 },
  feedback: { color: '#8C3326', backgroundColor: '#F9EAE4', paddingHorizontal: 11, paddingVertical: 8,
    borderRadius: 9, fontSize: 13, lineHeight: 18 },
  statusCard: { marginTop: 20, width: '92%', maxWidth: 480, alignSelf: 'center', padding: 15, gap: 10 },
  receiptBody: { padding: 16 },
  receiptCard: { width: '100%', maxWidth: 460, alignSelf: 'center', borderRadius: 20, borderWidth: 1, borderColor: C.line,
    backgroundColor: C.card, padding: 18, gap: 9 },
  receiptIcon: { width: 58, height: 58, borderRadius: 17, justifyContent: 'center', alignItems: 'center', backgroundColor: C.sage },
  receiptTitle: { fontSize: 27, letterSpacing: -0.6, color: C.ink },
  receiptText: { color: C.muted, fontSize: 15, lineHeight: 20 },
  receiptDetails: { backgroundColor: '#EAF1E4', borderRadius: 12, padding: 12, gap: 4, marginVertical: 4 },
  receiptTotal: { color: C.forest, fontSize: 27 },
  pressed: { opacity: 0.72 }
});
