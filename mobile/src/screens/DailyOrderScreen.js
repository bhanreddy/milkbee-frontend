import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, useWindowDimensions, View,
} from 'react-native';
import FormInput from '../components/FormInput';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Photo, ScreenHeader, StoreButton, deliveryLabel, displayFont, money } from '../components/Storefront';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { Colors } from '../theme/colors';
import { deliveryDate as localDeliveryDate } from '../utils/dates';
import { useProfileField } from '../utils/useProfileField';
import DeliveryWindows, { useDeliveryWindows } from '../components/DeliveryWindows';

const minimumQuantity = 0.5;
const maximumQuantity = 5;

function validDate(value, earliest) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < earliest) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function PanelTitle({ title, icon }) {
  return <View style={styles.panelHeading}>
    <Ionicons name={icon} size={19} color={Colors.primary} accessible={false} />
    <Text accessibilityRole="header" style={styles.panelTitle}>{title}</Text>
  </View>;
}

function OrderField({ label, error, multiline, style, ...props }) {
  return <View style={[styles.field, style]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <FormInput accessibilityLabel={label} {...props} multiline={multiline}
      style={[styles.input, multiline && styles.multiline, error && styles.inputError]} />
    {error ? <Text accessibilityLiveRegion="polite" style={styles.fieldError}>{error}</Text> : null}
  </View>;
}

function QuantityButton({ icon, label, disabled, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.stepButton, disabled && styles.stepDisabled, pressed && styles.pressed]}>
    <Ionicons name={icon} size={19} color={Colors.primary} accessible={false} />
  </Pressable>;
}

export default function DailyOrderScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const columns = width >= 750 && fontScale <= 1.25;
  const twoProductsPerRow = width / fontScale < 355;
  const { profile, coins, refreshUser, canOrder, loading: accountLoading } = useAuth();
  const initialProduct = typeof params.product === 'string' ? params.product : null;
  const selection = typeof params.selection === 'string' ? params.selection : initialProduct;
  const [productChoice, setProductChoice] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(() => {
    const earliest = localDeliveryDate(1);
    return typeof params.date === 'string' && validDate(params.date, earliest) ? params.date : earliest;
  });
  const [customDateOpen, setCustomDateOpen] = useState(false);
  const [redeemCoins, setRedeemCoins] = useState(false);
  const [deliverySlot, setDeliverySlot] = useProfileField(profile, 'deliverySlot', '');
  const windows = useDeliveryWindows(deliverySlot);
  const [name, setName] = useProfileField(profile, 'name', '');
  const [phone, setPhone] = useProfileField(profile, 'phone', '');
  const [address, setAddress] = useProfileField(profile, 'address', '');
  const [pincode, setPincode] = useProfileField(profile, 'pincode', '');
  const [editAddress, setEditAddress] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [bookingError, setBookingError] = useState('');
  const [products, setProducts] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const scroll = useRef(null);
  const deliveryOffset = useRef(0);
  const orderPending = useRef(false);

  const loadProducts = useCallback(() => api.getProducts(true).then(result => {
    setProducts(result.list);
    setCatalogError('');
  }).catch(error => setCatalogError(error.message)), []);
  useFocusEffect(useCallback(() => { void loadProducts(); }, [loadProducts]));

  const requestedProduct = productChoice?.source === selection ? productChoice.id : initialProduct;
  const product = products?.find(item => item.id === requestedProduct) ?? products?.[0];
  const receipt = confirmation?.selection === selection ? confirmation : null;
  const deliveryDays = [1, 2, 3].map(offset => localDeliveryDate(offset));
  const tomorrow = deliveryDays[0];
  const deliveryValid = validDate(date, tomorrow);
  const nameError = name.trim() ? '' : 'Enter the recipient’s name.';
  const phoneError = /^[6-9]\d{9}$/.test(phone.trim()) ? '' : 'Enter a valid 10-digit mobile number.';
  const pinError = /^[1-9]\d{5}$/.test(pincode.trim()) ? '' : 'Enter a 6-digit PIN code starting with 1–9.';
  const addressError = address.trim() ? '' : 'Enter the delivery address.';
  const detailsValid = !nameError && !phoneError && !pinError && !addressError;
  const showAddressInputs = canOrder && (editAddress || !detailsValid);
  const coinBalance = Math.max(0, coins ?? 0);
  const coinLimit = windows.pricing?.trialCoins ?? 0;
  const subtotal = Math.round((product?.trialPrice ?? product?.price ?? 0) * quantity * 100) / 100;
  const discount = redeemCoins ? Math.round(Math.min(subtotal, coinBalance, coinLimit) * 100) / 100 : 0;
  const total = Math.max(0, subtotal - discount);

  async function placeOrder() {
    if (!canOrder) return router.navigate('/auth');
    if (!product || !windows.selected || orderPending.current) return;
    setBookingError('');
    setAttempted(true);
    if (!deliveryValid) {
      setCustomDateOpen(true);
      scroll.current?.scrollTo({ y: deliveryOffset.current, animated: true });
      return;
    }
    if (!detailsValid) {
      setEditAddress(true);
      requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: true }));
      return;
    }

    orderPending.current = true;
    setSubmitting(true);
    try {
      const { order } = await api.createOrder({
        product: product.id, quantity, date, deliverySlot: windows.selected.id, redeemCoins: discount > 0,
        expectedSubtotal: subtotal, expectedDiscount: discount,
        name: name.trim(), phone: phone.trim(), pincode: pincode.trim(), address: address.trim(),
      });
      setConfirmation({ selection, order });
      void refreshUser();
    } catch (err) {
      if (err.status === 409) await Promise.all([loadProducts(), windows.retry(), refreshUser().catch(() => {})]);
      setBookingError(err.message || 'Could not place your order. Try again.');
    } finally {
      orderPending.current = false;
      setSubmitting(false);
    }
  }

  function startAnotherBooking() {
    setConfirmation(null);
    setAttempted(false);
    setRedeemCoins(false);
    setCustomDateOpen(false);
    setQuantity(1);
    setDate(localDeliveryDate(1));
  }

  const beginAddressEdit = () => setEditAddress(true);

  return <KeyboardAvoidingView style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScreenHeader title="Milk trial" subtitle="Book a single delivery"
      onBack={() => router.canGoBack() ? router.back() : router.navigate('/')} />
    {receipt ? <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={styles.receipt}>
        <View style={styles.receiptIcon}><Ionicons name="checkmark" size={32} color={Colors.primary} accessible={false} /></View>
        <Text accessibilityRole="header" style={styles.receiptTitle}>Order confirmed</Text>
        <Text style={styles.receiptProduct}>{receipt.order.productName} · {receipt.order.quantity} L</Text>
        <View style={styles.receiptSummary}>
          <View style={styles.summaryLine}><Text style={styles.bodyText}>Delivery day</Text><Text style={styles.summaryValue}>{deliveryLabel(receipt.order.date)}</Text></View>
          <View style={styles.summaryLine}><Text style={styles.bodyText}>Delivery window</Text><Text style={styles.summaryValue}>{receipt.order.deliveryWindow || receipt.order.deliverySlot}</Text></View>
          <View style={styles.summaryLine}><Text style={styles.bodyText}>Cash on delivery</Text><Text style={styles.summaryValue}>{money(receipt.order.total)}</Text></View>
        </View>
        <StoreButton label="View deliveries" icon="arrow-forward" onPress={() =>
          router.navigate({ pathname: '/deliveries', params: { deliveryDate: receipt.order.date } })} />
        <StoreButton label="Make another booking" tone="light" onPress={startAnotherBooking} />
      </View>
    </ScrollView> : <>
      <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={[styles.heroCopy, columns && styles.heroCopyWide]}>
            <Text accessibilityRole="header" style={[styles.heroTitle, twoProductsPerRow && fontScale <= 1.25 && styles.heroTitleCompact]}>
              Try MilkBee for a day
            </Text>
            <Text style={styles.heroDetail}>Chilled milk from Sangareddy Estate.</Text>
          </View>
          <Photo uri="/assets/morning-milk.jpg" style={[styles.heroImage, columns && styles.heroImageWide]} />
        </View>

        <View style={[styles.orderLayout, columns && styles.orderColumns]}>
          <View style={[styles.orderColumn, columns && styles.purchaseColumn]}>
            <View style={styles.milkSection}>
              <PanelTitle icon="water-outline" title="Choose your milk" />
              {catalogError ? <View style={styles.panel}>
                <Text accessibilityRole="alert" style={styles.fieldError}>{catalogError}</Text>
                <StoreButton label="Try again" tone="light" onPress={loadProducts} />
              </View> : !products ? <ActivityIndicator accessibilityLabel="Loading milk varieties" color={Colors.primary} style={styles.loading} />
                : products.length ? <View accessibilityRole="radiogroup" accessibilityLabel="Milk varieties" style={styles.productGrid}>
                  {products.map(item => {
                    const active = product?.id === item.id;
                    return <Pressable key={item.id} accessibilityRole="radio"
                      accessibilityLabel={`${item.name}, ${money(item.trialPrice ?? item.price)} per litre`}
                      aria-checked={active} disabled={submitting}
                      onPress={() => setProductChoice({ source: selection, id: item.id })}
                      style={({ pressed }) => [styles.productCard, twoProductsPerRow && styles.productHalf,
                        active && styles.productSelected, pressed && styles.pressed]}>
                      <View style={styles.productPhotoWrap}>
                        <Photo uri={item.img} style={StyleSheet.absoluteFill} />
                        <View style={[styles.radioMark, active && styles.radioMarkSelected]}>
                          {active ? <Ionicons name="checkmark" size={13} color={Colors.white} accessible={false} /> : null}
                        </View>
                      </View>
                      <View style={styles.productInfo}>
                        <Text style={styles.productName}>{item.name}</Text>
                        {item.fat ? <Text style={styles.productFat}>{item.fat} fat</Text> : null}
                        <Text style={styles.productPrice}>{money(item.trialPrice ?? item.price)}<Text style={styles.unit}> / L</Text></Text>
                      </View>
                    </Pressable>;
                  })}
                </View> : <Text style={styles.bodyText}>Milk is currently unavailable.</Text>}
            </View>

            <View style={[styles.panel, styles.quantityPanel]}>
              <PanelTitle icon="resize-outline" title="Quantity" />
              <View style={styles.stepper}>
                <QuantityButton icon="remove" label="Decrease quantity" disabled={quantity <= minimumQuantity || submitting}
                  onPress={() => setQuantity(value => Math.max(minimumQuantity, value - 0.5))} />
                <Text accessibilityLiveRegion="polite" style={styles.quantity}>{quantity} L</Text>
                <QuantityButton icon="add" label="Increase quantity" disabled={quantity >= maximumQuantity || submitting}
                  onPress={() => setQuantity(value => Math.min(maximumQuantity, value + 0.5))} />
              </View>
            </View>

            <View style={styles.panel} onLayout={event => { deliveryOffset.current = event.nativeEvent.layout.y; }}>
              <PanelTitle icon="calendar-outline" title="Delivery day" />
              <View accessibilityRole="radiogroup" accessibilityLabel="Upcoming delivery days" style={styles.dateRow}>
                {deliveryDays.map((day, index) => {
                  const label = deliveryLabel(day);
                  const [weekday, shortDate] = label.split(', ');
                  const active = date === day;
                  return <Pressable key={day} accessibilityRole="radio" accessibilityLabel={index === 0 ? `Tomorrow, ${label}` : label}
                    aria-checked={active} disabled={submitting}
                    onPress={() => { setDate(day); setCustomDateOpen(false); }}
                    style={({ pressed }) => [styles.dateCard, active && styles.dateSelected, pressed && styles.pressed]}>
                    <Text style={[styles.dateName, active && styles.dateNameSelected]}>{index === 0 ? 'Tomorrow' : weekday}</Text>
                    <Text style={styles.bodyText}>{shortDate || label}</Text>
                  </Pressable>;
                })}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={customDateOpen ? 'Hide date entry' : 'Choose another date'}
                aria-expanded={customDateOpen} disabled={submitting}
                onPress={() => setCustomDateOpen(value => !value)} style={({ pressed }) => [styles.dateLink, pressed && styles.pressed]}>
                <Text style={styles.linkText}>{customDateOpen ? 'Hide date entry' : deliveryValid && !deliveryDays.includes(date) ? deliveryLabel(date) : 'Choose another date'}</Text>
                <Ionicons name={customDateOpen ? 'chevron-up' : 'chevron-down'} size={14} color={Colors.primary} accessible={false} />
              </Pressable>
              {customDateOpen ? <OrderField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} editable={!submitting}
                placeholder="YYYY-MM-DD" maxLength={10}
                error={attempted && !deliveryValid ? 'Choose a valid date from tomorrow onwards.' : ''} /> : null}
              {attempted && !deliveryValid && !customDateOpen ? <Text style={styles.fieldError}>Choose a valid delivery day.</Text> : null}
              <View style={styles.window}>
                <Ionicons name="time-outline" size={17} color={Colors.primary} accessible={false} />
                <Text style={styles.windowText}>Delivery window</Text>
              </View>
              <DeliveryWindows windows={windows} onChange={setDeliverySlot} disabled={submitting} />
            </View>
          </View>

          <View style={[styles.orderColumn, columns && styles.detailsColumn]}>
            <View style={styles.panel}>
              <View style={styles.addressHeading}>
                <PanelTitle icon="location-outline" title="Delivery address" />
                {canOrder && detailsValid ? <Pressable accessibilityRole="button"
                  accessibilityLabel={showAddressInputs ? 'Done editing delivery address' : 'Edit delivery address'}
                  aria-expanded={showAddressInputs} disabled={submitting}
                  onPress={() => setEditAddress(value => !value)} style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
                  <Text style={styles.linkText}>{showAddressInputs ? 'Done' : 'Edit'}</Text>
                </Pressable> : null}
              </View>
              {showAddressInputs ? <View style={styles.fields}>
                <OrderField label="Recipient name" value={name} onChangeText={setName} onFocus={beginAddressEdit} placeholder="Full name"
                  autoComplete="name" editable={!submitting} error={attempted && nameError} />
                <View style={styles.contactRow}>
                  <OrderField style={styles.contactField} label="Mobile number" value={phone} onChangeText={setPhone} onFocus={beginAddressEdit} placeholder="10-digit number"
                    keyboardType="phone-pad" autoComplete="tel-national" maxLength={10} editable={!submitting} error={attempted && phoneError} />
                  <OrderField style={styles.contactField} label="PIN code" value={pincode} onChangeText={value => { setPincode(value); setBookingError(''); }} onFocus={beginAddressEdit} placeholder="6 digits"
                    keyboardType="number-pad" autoComplete="postal-code" maxLength={6} editable={!submitting} error={attempted && pinError} />
                </View>
                <OrderField label="Street address" value={address} onChangeText={setAddress} onFocus={beginAddressEdit} multiline editable={!submitting}
                  placeholder="House number, street and locality" autoComplete="street-address" maxLength={300} error={attempted && addressError} />
              </View> : canOrder ? <View style={styles.addressDetails}>
                <Text style={styles.summaryValue}>{name}</Text>
                <Text style={styles.bodyText}>{address} · {pincode}</Text>
                <Text style={styles.bodyText}>{phone}</Text>
              </View> : <Text style={styles.bodyText}>{accountLoading ? 'Checking for a saved address…' : 'Sign in to use your saved address.'}</Text>}
            </View>

            {coinBalance > 0 && coinLimit > 0 ? <View style={styles.rewards}>
              <View style={styles.rewardIcon}><Ionicons name="ribbon-outline" size={22} color={Colors.amberDark} accessible={false} /></View>
              <View style={styles.flex}>
                <Text style={styles.summaryValue}>Use Gold Coins</Text>
                <Text style={styles.rewardDetail}>{discount ? `${money(discount)} off this order` : `${coinBalance} available · Up to ${money(coinLimit)} off`}</Text>
              </View>
              <Switch value={redeemCoins} onValueChange={setRedeemCoins} disabled={submitting} accessibilityLabel="Use Gold Coins"
                trackColor={{ false: Colors.surfaceBorderStrong, true: Colors.pasture }} thumbColor={Colors.white} />
            </View> : null}

            {product ? <View style={styles.panel}>
              <PanelTitle icon="receipt-outline" title="Order summary" />
              <View style={styles.summaryLine}>
                <Text style={styles.bodyText}>{product.short || product.name} · {quantity} L</Text>
                <Text style={styles.summaryValue}>{money(subtotal)}</Text>
              </View>
              {discount > 0 ? <View style={styles.summaryLine}>
                <Text style={styles.bodyText}>Gold Coins</Text><Text style={styles.savings}>−{money(discount)}</Text>
              </View> : null}
              <View style={[styles.summaryLine, styles.summaryTotal]}>
                <Text style={styles.summaryValue}>Cash on delivery</Text><Text style={styles.summaryValue}>{money(total)}</Text>
              </View>
            </View> : null}
          </View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom }]}>
        <View style={styles.footerInner}>
          {bookingError ? <Text accessibilityRole="alert" style={styles.bookingError}>{bookingError}</Text> : null}
          <View style={styles.checkoutRow}>
            <View style={styles.checkoutPrice}>
              <Text style={styles.checkoutLabel}>Cash on delivery</Text>
              <Text accessibilityLiveRegion="polite" style={styles.checkoutTotal}>{product ? money(total) : '—'}</Text>
            </View>
            <StoreButton label={submitting ? 'Placing order…' : canOrder ? 'Book trial' : 'Sign in to book'} icon="arrow-forward" tone="gold"
              disabled={submitting || accountLoading || !product || !windows.selected || !!windows.error} onPress={placeOrder} style={styles.checkoutButton} />
          </View>
        </View>
      </View>
    </>}
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.canvas },
  scroll: { flex: 1 },
  scrollContent: { alignSelf: 'center', width: '100%', maxWidth: 940, padding: 14, paddingBottom: 24, gap: 17 },
  flex: { flex: 1, minWidth: 0 },
  hero: { minHeight: 148, justifyContent: 'center', backgroundColor: Colors.primary, borderRadius: 21, overflow: 'hidden' },
  heroCopy: { width: '62%', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 16, gap: 6 },
  heroCopyWide: { width: '58%' },
  heroTitle: { fontFamily: displayFont, fontSize: 34, lineHeight: 35, fontWeight: '700', letterSpacing: -0.85, color: Colors.white },
  heroTitleCompact: { fontSize: 29, lineHeight: 31 },
  heroDetail: { fontSize: 12, lineHeight: 17, color: Colors.textLightMuted, maxWidth: 240 },
  heroImage: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '38%', backgroundColor: Colors.primaryLight },
  heroImageWide: { width: '42%' },
  orderLayout: { gap: 14 },
  orderColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  orderColumn: { gap: 14, minWidth: 0 },
  purchaseColumn: { flex: 1.24 },
  detailsColumn: { flex: 1 },
  milkSection: { gap: 10 },
  panel: { borderRadius: 16, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.surfaceBorder, padding: 13, gap: 10 },
  panelHeading: { flexDirection: 'row', minWidth: 0, flexShrink: 1, alignItems: 'center', gap: 7 },
  panelTitle: { flexShrink: 1, color: Colors.textPrimary, fontWeight: '900', fontSize: 17, letterSpacing: -0.35 },
  loading: { padding: 23 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  productCard: { flexBasis: '30%', flexGrow: 1, minWidth: 0, maxWidth: '34%', overflow: 'hidden', borderRadius: 13,
    borderWidth: 1, borderColor: Colors.surfaceBorder, backgroundColor: Colors.surface },
  productHalf: { flexBasis: '43%', maxWidth: '50%' },
  productSelected: { borderColor: Colors.selectionBorder, backgroundColor: Colors.selection },
  productPhotoWrap: { height: 68 },
  radioMark: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderWidth: 1, borderColor: Colors.surfaceBorderStrong,
    borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.white },
  radioMarkSelected: { borderColor: Colors.white, backgroundColor: Colors.primary },
  productInfo: { flex: 1, paddingHorizontal: 8, paddingVertical: 8, gap: 3 },
  productName: { fontSize: 12, lineHeight: 15, fontWeight: '800', color: Colors.textPrimary },
  productFat: { fontSize: 10, lineHeight: 13, color: Colors.textMuted },
  productPrice: { marginTop: 'auto', paddingTop: 1, fontSize: 16, fontWeight: '900', color: Colors.primary, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 10, fontWeight: '700', color: Colors.textMuted },
  pressed: { opacity: 0.72 },
  quantityPanel: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.surfaceBorder },
  stepButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  stepDisabled: { opacity: 0.38 },
  quantity: { minWidth: 50, paddingHorizontal: 5, color: Colors.primary, fontSize: 15, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateCard: { flexGrow: 1, flexBasis: '27%', minWidth: 0, borderRadius: 10, borderWidth: 1, borderColor: Colors.surfaceBorder,
    backgroundColor: Colors.surfaceSubtle, paddingHorizontal: 6, paddingVertical: 8, alignItems: 'center', gap: 2 },
  dateSelected: { backgroundColor: Colors.selection, borderColor: Colors.selectionBorder },
  dateName: { color: Colors.textPrimary, fontWeight: '800', fontSize: 12, textAlign: 'center' },
  dateNameSelected: { color: Colors.primary },
  dateLink: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30 },
  linkText: { color: Colors.primary, fontSize: 13, fontWeight: '800' },
  window: { padding: 9, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 9, backgroundColor: Colors.amberSoft },
  windowText: { flexShrink: 1, fontSize: 12, color: Colors.amberDark },
  addressHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  editButton: { minHeight: 44, marginVertical: -9, paddingHorizontal: 8, justifyContent: 'center' },
  addressDetails: { gap: 3 },
  fields: { gap: 11 },
  field: { minWidth: 0, gap: 5 },
  contactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  contactField: { flex: 1, minWidth: 0 },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: Colors.textPrimary },
  input: { minWidth: 0, minHeight: 44, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 10,
    fontSize: 14 },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  inputError: { borderColor: Colors.terracotta },
  fieldError: { color: Colors.terracottaDark, fontSize: 12, lineHeight: 17 },
  rewards: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 12, gap: 9, borderWidth: 1,
    borderColor: Colors.amberBorder, backgroundColor: Colors.amberSoft },
  rewardIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.amberLight, alignItems: 'center', justifyContent: 'center' },
  rewardDetail: { color: Colors.amberDark, fontSize: 12, lineHeight: 17 },
  bodyText: { flexShrink: 1, fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  summaryLine: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 },
  summaryValue: { flexShrink: 1, fontSize: 13, fontWeight: '800', color: Colors.textPrimary },
  savings: { fontSize: 13, fontWeight: '800', color: Colors.pasture },
  summaryTotal: { borderTopWidth: 1, borderTopColor: Colors.surfaceBorder, paddingTop: 9 },
  footer: { backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.surfaceBorder },
  footerInner: { width: '100%', maxWidth: 940, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 9, gap: 7 },
  checkoutRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  checkoutPrice: { flexGrow: 1, minWidth: 95, gap: 1 },
  checkoutLabel: { fontSize: 11, fontWeight: '800', color: Colors.textSecondary },
  checkoutTotal: { fontSize: 24, lineHeight: 28, fontWeight: '900', color: Colors.primary, fontVariant: ['tabular-nums'] },
  checkoutButton: { flexGrow: 1, minWidth: 150, minHeight: 47, borderRadius: 13 },
  bookingError: { padding: 9, backgroundColor: Colors.terracottaSoft, color: Colors.terracottaDark, borderRadius: 9, fontSize: 13, fontWeight: '700' },
  receipt: { alignSelf: 'center', width: '100%', maxWidth: 510, padding: 18, backgroundColor: Colors.white, borderRadius: 22,
    borderWidth: 1, borderColor: Colors.surfaceBorder, gap: 12 },
  receiptIcon: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.pastureSoft },
  receiptTitle: { fontFamily: displayFont, fontSize: 31, fontWeight: '700', color: Colors.primary },
  receiptProduct: { color: Colors.textPrimary, fontSize: 14, fontWeight: '700' },
  receiptSummary: { padding: 12, borderRadius: 12, backgroundColor: Colors.surfaceSubtle, gap: 9 },
});
