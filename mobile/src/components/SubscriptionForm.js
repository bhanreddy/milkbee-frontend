import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import FormInput from './FormInput';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';
import { addDeliveryDays } from '../utils/dates';
import { motionRange, useEntrance } from '../utils/homeMotion';
import { Photo, deliveryLabel, money } from './Storefront';

export const deliveryCountLabel = count => `${count} ${count === 1 ? 'delivery' : 'deliveries'}`;
const packaging = [
  { id: 'glass', label: 'Returnable glass bottle' },
  { id: 'pouch', label: 'Pouch' }
];
const danger = '#8C3326';

export function PlanButton({ label, accessibilityLabel = label, onPress, icon, disabled = false, secondary = false, style }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary,
      disabled && styles.disabled, pressed && styles.pressed, style]}>
    <Text style={[styles.buttonText, type.strong, secondary && styles.buttonTextSecondary]}>{label}</Text>
    {icon ? <Ionicons name={icon} size={17} color={secondary ? C.forest : C.onForest} accessible={false} /> : null}
  </Pressable>;
}

function Heading({ children, headingRef }) {
  const type = useHomeType();
  return <Text ref={headingRef} accessibilityRole="header" tabIndex={-1} style={[styles.heading, type.display]}>{children}</Text>;
}

function Choice({ title, detail, price, active, onPress, disabled = false, featured = false, motion = false, image, style }) {
  const type = useHomeType();
  const onDark = active && featured;
  const selection = useEntrance(motion && onDark, 280);
  const option = <Pressable accessibilityRole="radio" accessibilityLabel={[title, detail, price].filter(Boolean).join(', ')}
    accessibilityState={{ checked: active, disabled }} aria-checked={active} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, featured && styles.planChoice, active && styles.choiceActive, onDark && styles.featured,
      image && styles.withPhoto, pressed && styles.pressed, !featured && style]}>
    {image ? <Photo uri={image} style={styles.milkPhoto} /> : null}
    <View style={[styles.choiceCopy, featured && styles.planCopy]}>
      <Text style={[featured ? styles.planTitle : styles.choiceTitle, featured ? type.display : type.strong,
        onDark && styles.onDark]}>{title}</Text>
      {detail ? <Text style={[styles.detail, type.body, onDark && styles.darkDetail]}>{detail}</Text> : null}
      {price ? <Text style={[styles.optionPrice, type.strong, onDark && styles.onDark]}>{price}</Text> : null}
    </View>
    <View style={[styles.radio, active && styles.radioActive, onDark && styles.radioOnDark]}>
      {active ? <Animated.View style={motion && { opacity: motionRange(selection, 0.35, 1),
        transform: [{ scale: motionRange(selection, 0.6, 1) }] }}>
        <Ionicons name="checkmark" size={13} color={onDark ? C.forest : C.onForest} accessible={false} />
      </Animated.View> : null}
    </View>
  </Pressable>;
  if (!featured) return option;
  return <Animated.View style={[style, motion && { transform: [{ scale: motionRange(selection, 0.96, 1) }] }]}>
    {option}
  </Animated.View>;
}

function StepButton({ label, icon, disabled, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.stepButton, disabled && styles.disabled, pressed && styles.pressed]}>
    <Ionicons name={icon} size={20} color={C.forest} accessible={false} />
  </Pressable>;
}

export function SubscriptionSetup({ plans, model, selectPlan, products, product, selectMilk, quantity, changeQuantity,
  headingRef, twoColumns, compact, small, motion }) {
  const type = useHomeType();
  return <>
    <View style={[styles.hero, compact && styles.heroCompact]}>
      <View style={styles.heroCopy}>
        <Text accessibilityRole="header" style={[styles.heroTitle, type.display, small && styles.heroTitleSmall]}>
          Fresh milk for your mornings
        </Text>
      </View>
      <Photo uri="/assets/morning-milk.jpg" style={[styles.heroPhoto, compact && styles.heroPhotoCompact]} />
    </View>
    <View style={styles.section}>
      <Heading headingRef={headingRef}>Choose a plan</Heading>
      <View accessibilityRole="radiogroup" accessibilityLabel="Milk plan" style={[styles.options, twoColumns && styles.optionGrid]}>
        {plans.map(plan => <Choice key={plan.id} featured motion={motion} title={plan.name} detail={plan.schedule || deliveryCountLabel(plan.deliveryCount)}
          price={money((plan.pricePerLitre ?? product.price) * quantity * plan.deliveryCount)} active={plan.id === model.id}
          onPress={() => selectPlan(plan.id)} style={twoColumns && styles.half} />)}
      </View>
    </View>
    <View style={styles.section}>
      <Heading>Choose your milk</Heading>
      <View accessibilityRole="radiogroup" accessibilityLabel="Milk variety" style={styles.options}>
        {products.map(milk => <Choice key={milk.id} title={milk.name} detail={`${money(model.pricePerLitre ?? milk.price)} / litre`} image={milk.img}
          active={milk.id === product.id} onPress={() => selectMilk(milk.id)} />)}
      </View>
      <View style={[styles.quantityRow, compact && styles.quantityStack]}>
        <View style={styles.choiceCopy}>
          <Text style={[styles.choiceTitle, type.strong]}>Litres per delivery</Text>
          <Text style={[styles.detail, type.body]}>{money((model.pricePerLitre ?? product.price) * quantity)} per delivery</Text>
        </View>
        <View style={styles.stepper}>
          <StepButton label="Decrease quantity" icon="remove" disabled={quantity <= 0.5} onPress={() => changeQuantity(-0.5)} />
          <Text accessibilityLiveRegion="polite" style={[styles.stepValue, type.strong]}>{quantity} L</Text>
          <StepButton label="Increase quantity" icon="add" disabled={quantity >= 5} onPress={() => changeQuantity(0.5)} />
        </View>
      </View>
    </View>
  </>;
}

function DeliveryField({ label, error, style, multiline, ...props }) {
  const type = useHomeType();
  return <View style={[styles.field, style]}>
    <Text style={[styles.fieldLabel, type.strong]}>{label}</Text>
    <FormInput {...props} accessibilityLabel={label} multiline={multiline}
      aria-invalid={error ? true : undefined} style={[styles.input, type.body, multiline && styles.multiline, error && styles.invalid]} />
    {error ? <Text accessibilityLiveRegion="polite" style={[styles.errorText, type.body]}>{error}</Text> : null}
  </View>;
}

function DeliveryDate({ tomorrow, date, firstDelivery, updateDate, customDate, toggleCustomDate, error, disabled, compact }) {
  const type = useHomeType();
  const dates = [tomorrow, addDeliveryDays(tomorrow, 2), addDeliveryDays(tomorrow, 6)];
  const labels = ['Tomorrow', 'In 3 days', 'In a week'];
  const dateAction = customDate ? 'Hide custom date'
    : firstDelivery && !dates.includes(date) ? `Start ${deliveryLabel(firstDelivery)}` : 'Choose another date';
  return <View style={styles.options}>
    <View accessibilityRole="radiogroup" accessibilityLabel="Start date" style={[styles.options, !compact && styles.optionGrid]}>
      {dates.map((value, index) => <Pressable key={value} accessibilityRole="radio"
        accessibilityLabel={`${labels[index]}, ${deliveryLabel(value)}`} accessibilityState={{ checked: date === value, disabled }}
        aria-checked={date === value} disabled={disabled} onPress={() => updateDate(value, false)}
        style={({ pressed }) => [styles.dateChoice, !compact && styles.dateColumn,
          date === value && styles.choiceActive, pressed && styles.pressed]}>
        <Text style={[styles.choiceTitle, type.strong]}>{labels[index]}</Text>
        <Text style={[styles.detail, type.body]}>{deliveryLabel(value)}</Text>
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={dateAction} aria-expanded={customDate} disabled={disabled}
      onPress={toggleCustomDate} style={styles.textAction}>
      <Ionicons name="calendar-outline" size={17} color={C.forest} accessible={false} />
      <Text style={[styles.textActionLabel, type.strong]}>{dateAction}</Text>
    </Pressable>
    {customDate ? <DeliveryField label="Start date (YYYY-MM-DD)" value={date} onChangeText={value => updateDate(value, true)}
      error={error} editable={!disabled} maxLength={10} autoCorrect={false} placeholder="YYYY-MM-DD" /> : null}
    {!customDate && error ? <Text accessibilityLiveRegion="polite" style={[styles.errorText, type.body]}>{error}</Text> : null}
  </View>;
}

export function SubscriptionDelivery({ headingRef, timing, windows, changeSlot, bottlePref, changeBottle,
  canOrder, fields, markAddressPosition, coinBalance, coinLimit, coinDiscount, redeemCoins, changeCoins, disabled, compact, twoColumns }) {
  const type = useHomeType();
  return <>
    <View style={styles.section}>
      <Heading headingRef={headingRef}>First delivery</Heading>
      <DeliveryDate {...timing} disabled={disabled} compact={compact} />
    </View>
    <View style={styles.section}>
      <Heading>Delivery preferences</Heading>
      <Text style={[styles.fieldLabel, type.strong]}>Delivery window</Text>
      {windows.error ? <View style={styles.options}>
        <Text accessibilityRole="alert" style={[styles.errorText, type.body]}>{windows.error}</Text>
        <PlanButton label="Retry delivery windows" secondary onPress={windows.retry} />
      </View> : windows.loading ? <ActivityIndicator accessibilityLabel="Loading delivery windows" color={C.forest} />
        : windows.slots.length ? <View accessibilityRole="radiogroup" accessibilityLabel="Delivery windows"
          style={[styles.options, twoColumns && styles.optionGrid]}>
          {windows.slots.map(slot => <Choice key={slot.id} title={slot.name} detail={slot.window} active={slot.id === windows.selected?.id}
            disabled={disabled} onPress={() => changeSlot(slot.id)} style={twoColumns && styles.half} />)}
        </View> : <Text style={[styles.detail, type.body]}>No delivery windows are currently available.</Text>}
      <Text style={[styles.fieldLabel, styles.packageLabel, type.strong]}>Packaging</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Packaging" style={[styles.options, twoColumns && styles.optionGrid]}>
        {packaging.map(item => <Choice key={item.id} title={item.label} active={bottlePref === item.id} disabled={disabled}
          onPress={() => changeBottle(item.id)} style={twoColumns && styles.half} />)}
      </View>
    </View>
    <View style={styles.section} onLayout={markAddressPosition}>
      <Heading>Delivery address</Heading>
      {canOrder ? <View style={[styles.options, twoColumns && styles.optionGrid]}>
        {fields.map(({ label, fullWidth, ...props }) => <DeliveryField key={label} label={label}
          {...props} editable={!disabled} style={twoColumns && (fullWidth ? styles.full : styles.half)} />)}
      </View> : <Text style={[styles.detail, type.body]}>Sign in to use your saved address or enter a new one.</Text>}
    </View>
    {canOrder && coinBalance > 0 && coinLimit > 0 ? <View style={styles.coinCard}>
      <View style={styles.coinIcon}><Ionicons name="medal-outline" size={22} color={C.onGold} accessible={false} /></View>
      <View style={styles.choiceCopy}>
        <Text style={[styles.choiceTitle, type.strong]}>Use Gold Coins</Text>
        <Text style={[styles.detail, type.body]}>{coinDiscount > 0 ? `${money(coinDiscount)} off this plan` : `${coinBalance} available · Up to ${money(coinLimit)} off`}</Text>
      </View>
      <Switch accessibilityLabel="Use Gold Coins" value={redeemCoins} onValueChange={changeCoins} disabled={disabled}
        trackColor={{ false: C.line, true: C.forestAccent }} thumbColor={C.card} />
    </View> : null}
  </>;
}

function SummaryLine({ label, value }) {
  const type = useHomeType();
  return <View style={styles.summaryLine}>
    <Text style={[styles.detail, type.body]}>{label}</Text>
    <Text style={[styles.summaryValue, type.strong]}>{value}</Text>
  </View>;
}

export function SubscriptionSummary({ model, product, quantity, firstDelivery, slot, subtotal, discount, total, action, feedback }) {
  const type = useHomeType();
  return <View style={styles.summary}>
    <View style={styles.summaryHeader}>
      <View style={styles.summaryIcon}><Ionicons name="calendar-outline" size={18} color={C.forest} accessible={false} /></View>
      <Text accessibilityRole="header" style={[styles.summaryTitle, type.display]}>Your plan</Text>
    </View>
    <Text style={[styles.summaryName, type.strong]}>{model.name}</Text>
    <Text style={[styles.detail, type.body]}>{product.name} · {quantity} L per delivery</Text>
    <View style={styles.summaryLines}>
      {firstDelivery ? <SummaryLine label="First delivery" value={deliveryLabel(firstDelivery)} /> : null}
      {slot ? <SummaryLine label="Delivery window" value={slot.window} /> : null}
      <SummaryLine label={deliveryCountLabel(model.deliveryCount)} value={money(subtotal)} />
      {discount > 0 ? <SummaryLine label="Gold Coins" value={`−${money(discount)}`} /> : null}
    </View>
    {action ? <>
      <View style={styles.summaryTotal} accessibilityLiveRegion="polite">
        <Text style={[styles.summaryValue, type.strong]}>Plan total</Text>
        <Text style={[styles.total, type.display]}>{money(total)}</Text>
      </View>
      <Text style={[styles.detail, type.body]}>Fixed term · Pay separately</Text>
      {feedback}
      <PlanButton {...action} />
    </> : <Text style={[styles.detail, type.body]}>Fixed term · Pay separately</Text>}
  </View>;
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', backgroundColor: C.forest, borderRadius: 20, overflow: 'hidden' },
  heroCompact: { flexDirection: 'column' },
  heroCopy: { flex: 1.3, paddingHorizontal: 16, paddingVertical: 18, minWidth: 0, justifyContent: 'center' },
  heroPhoto: { flex: 1, minHeight: 144 },
  heroPhotoCompact: { flex: 0, height: 115, minHeight: 0 },
  heroTitle: { color: C.onForest, fontSize: 33, letterSpacing: -0.8, lineHeight: 34 },
  heroTitleSmall: { fontSize: 26, lineHeight: 28 },
  section: { gap: 11 },
  heading: { color: C.ink, fontSize: 24, letterSpacing: -0.55 },
  options: { gap: 8 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  half: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
  full: { flexBasis: '100%' },
  choice: { minHeight: 48, paddingVertical: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  planChoice: { flex: 1, paddingHorizontal: 10, gap: 6 },
  choiceActive: { backgroundColor: '#EAF1E4', borderColor: C.forestAccent },
  featured: { backgroundColor: C.forest, borderColor: C.forest },
  withPhoto: { alignItems: 'center', paddingVertical: 6, paddingLeft: 6, gap: 10 },
  milkPhoto: { width: 55, height: 57, borderRadius: 10 },
  choiceCopy: { flex: 1, minWidth: 0, gap: 3 },
  planCopy: { alignSelf: 'stretch' },
  choiceTitle: { color: C.ink, fontSize: 15, flexShrink: 1 },
  planTitle: { color: C.ink, fontSize: 17, letterSpacing: -0.25 },
  detail: { color: C.muted, fontSize: 13, lineHeight: 18 },
  optionPrice: { color: C.forest, fontSize: 16, marginTop: 'auto', paddingTop: 4 },
  onDark: { color: C.onForest },
  darkDetail: { color: '#E2EADB' },
  radio: { width: 20, height: 20, borderWidth: 1, borderColor: '#ABB8AA', borderRadius: 10,
    alignItems: 'center', justifyContent: 'center' },
  radioActive: { backgroundColor: C.forest, borderColor: C.forest },
  radioOnDark: { backgroundColor: C.gold, borderColor: C.gold },
  quantityRow: { gap: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card,
    borderWidth: 1, borderColor: C.line, borderRadius: 15, padding: 10 },
  quantityStack: { flexDirection: 'column', alignItems: 'stretch' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'center' },
  stepButton: { minHeight: 44, minWidth: 44, borderRadius: 11, backgroundColor: C.sage,
    alignItems: 'center', justifyContent: 'center' },
  stepValue: { color: C.forest, fontSize: 16, minWidth: 44, textAlign: 'center' },
  dateChoice: { padding: 10, minHeight: 62, borderWidth: 1, borderColor: C.line, borderRadius: 13,
    backgroundColor: C.card, justifyContent: 'center', gap: 3 },
  dateColumn: { flex: 1, minWidth: 0 },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8 },
  textActionLabel: { color: C.forest, fontSize: 14, flexShrink: 1 },
  packageLabel: { marginTop: 3 },
  field: { gap: 5 },
  fieldLabel: { color: C.ink, fontSize: 14 },
  input: { minHeight: 47, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, fontSize: 16 },
  multiline: { minHeight: 68, textAlignVertical: 'top' },
  invalid: { borderColor: danger },
  errorText: { color: danger, fontSize: 13, lineHeight: 18 },
  coinCard: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#F7EDD0', borderRadius: 15, padding: 12 },
  coinIcon: { backgroundColor: C.gold, width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  summary: { borderWidth: 1, borderColor: C.line, borderRadius: 18, backgroundColor: C.card, padding: 15, gap: 8 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 3 },
  summaryIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center' },
  summaryTitle: { color: C.ink, fontSize: 22, letterSpacing: -0.4, flexShrink: 1 },
  summaryName: { color: C.ink, fontSize: 16 },
  summaryLines: { borderTopWidth: 1, borderColor: C.line, paddingTop: 10, marginTop: 3, gap: 7 },
  summaryLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  summaryValue: { color: C.ink, fontSize: 14 },
  summaryTotal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#EAF1E4', borderRadius: 12, padding: 11, gap: 5 },
  total: { color: C.forest, fontSize: 26, letterSpacing: -0.6 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48,
    paddingHorizontal: 12, paddingVertical: 9, backgroundColor: C.forest, borderRadius: 12, borderWidth: 1, borderColor: C.forest },
  buttonText: { color: C.onForest, fontSize: 14, textAlign: 'center', flexShrink: 1 },
  buttonSecondary: { backgroundColor: C.card, borderColor: C.line },
  buttonTextSecondary: { color: C.forest },
  disabled: { opacity: 0.48 },
  pressed: { opacity: 0.73 }
});
