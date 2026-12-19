import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';
import { motionRange, useEntrance } from '../utils/homeMotion';
import { deliveryLabel, money } from './Storefront';

const statusStyles = {
  Active: ['repeat-outline', C.forest, C.sage],
  Scheduled: ['calendar-outline', C.forest, C.sage],
  Confirmed: ['checkmark-outline', C.forest, C.sage],
  Delivered: ['checkmark-done-outline', C.onForest, C.forest],
  Completed: ['checkmark-done-outline', C.onForest, C.forest],
  Pending: ['time-outline', C.onGold, C.gold],
  Paused: ['pause-outline', C.onGold, C.gold],
  Cancelled: ['close-outline', C.error, C.errorTint],
  Failed: ['alert-outline', C.error, C.errorTint],
  Unavailable: ['alert-outline', C.error, C.errorTint]
};
const buttonInk = { primary: C.onForest, gold: C.onGold, destructive: C.error };
const milkNames = { 'a2-cow': 'A2 Gir Cow Farm Milk', buffalo: 'Buffalo Farm Milk', 'classic-cow': 'Classic Farmstead Cow Milk' };
const dateLabel = (date, today) => date
  ? `${deliveryLabel(date)}${date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`}`
  : 'Date unavailable';
const countLabel = (quantity, unit) => `${quantity} ${unit}${quantity === 1 ? '' : 's'}`;

export function OrderStatus({ status }) {
  const type = useHomeType();
  const label = status ? status.replace(/[_-]/g, ' ').replace(/^./, letter => letter.toUpperCase()) : 'Status unavailable';
  const [icon, color, backgroundColor] = statusStyles[label] || ['ellipse-outline', C.ink, C.line];
  return <View style={[styles.status, { backgroundColor }]}>
    <Ionicons name={icon} size={13} color={color} aria-hidden accessible={false} />
    <Text style={[styles.statusText, type.strong, { color }]}>{label}</Text>
  </View>;
}

export function OrderButton({ label, icon, onPress, disabled = false, tone, style }) {
  const type = useHomeType();
  const color = buttonInk[tone] ?? C.forest;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, styles[`${tone}Button`],
      pressed && styles.pressed, disabled && styles.disabled, style]}>
    {icon ? <Ionicons name={icon} size={16} color={color} aria-hidden accessible={false} /> : null}
    <Text style={[styles.buttonLabel, type.strong, { color }]}>{label}</Text>
  </Pressable>;
}

function CardHeading({ icon, title, subtitle, status }) {
  const type = useHomeType();
  return <View style={styles.cardHeader}>
    <View style={styles.identity}>
      <View style={styles.cardIcon}><Ionicons name={icon} size={20} color={C.forest} aria-hidden accessible={false} /></View>
      <View style={styles.copy}>
        <Text style={[styles.cardTitle, type.display]}>{title}</Text>
        {subtitle ? <Text style={[styles.note, type.body]}>{subtitle}</Text> : null}
      </View>
    </View>
    <OrderStatus status={status} />
  </View>;
}

function CardSummary({ icon, label, detail, total, totalLabel }) {
  const type = useHomeType();
  return <View style={styles.summary}>
    <View style={styles.summaryLine}>
      <Ionicons name={icon} size={16} color={C.forest} aria-hidden accessible={false} />
      <View style={styles.copy}>
        <Text style={[styles.summaryTitle, type.strong]}>{label}</Text>
        {detail ? <Text style={[styles.note, type.body]}>{detail}</Text> : null}
      </View>
    </View>
    {total != null ? <View style={styles.totalBlock}>
      <Text style={[styles.note, type.body]}>{totalLabel}</Text>
      <Text style={[styles.total, type.display]}>{money(total)}</Text>
    </View> : null}
  </View>;
}

export function SubscriptionHistoryCard({ sub, today, open, onSelect, onToggle, onRebook, busy, actionsDisabled, motion }) {
  const type = useHomeType();
  const enter = useEntrance(open && motion, 260);
  const status = sub.lastDeliveryDate < today && ['active', 'paused'].includes(sub.status) ? 'completed' : sub.status;
  const title = sub.planName || 'Milk subscription';
  const milk = sub.productName || milkNames[sub.product] || sub.product;
  const first = dateLabel(sub.firstDeliveryDate || sub.startDate, today);
  const last = sub.lastDeliveryDate ? dateLabel(sub.lastDeliveryDate, today) : null;
  const duration = last && last !== first ? `${first} – ${last}` : first;
  const paused = status === 'paused';

  return <View style={[styles.card, open && styles.openCard]}>
    <Pressable accessibilityRole="button"
      accessibilityLabel={[title, milk, duration, status, sub.total != null && money(sub.total)].filter(Boolean).join(', ')}
      accessibilityState={{ expanded: open }} aria-expanded={open} onPress={onSelect}
      style={({ pressed }) => [styles.selectPlan, pressed && styles.pressed]}>
      <CardHeading icon="repeat-outline" title={title} subtitle={milk} status={status} />
      <CardSummary icon="calendar-outline" label={duration} total={sub.total} totalLabel="Plan total" />
      <View style={styles.disclosure}>
        <Text style={[styles.disclosureLabel, type.strong]}>{open ? 'Hide plan details' : 'View plan details'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.forest} aria-hidden accessible={false} />
      </View>
    </Pressable>
    {open ? <Animated.View style={[styles.planDetails, motion && {
      opacity: motionRange(enter, 0.5, 1), transform: [{ translateY: motionRange(enter, 5, 0) }]
    }]}>
      <View style={styles.facts}>
        {sub.quantity != null ? <Text style={[styles.fact, type.strong]}>{sub.quantity} L per delivery</Text> : null}
        {sub.deliveryCount != null ? <Text style={[styles.fact, type.strong]}>{sub.deliveryCount} {sub.deliveryCount === 1 ? 'delivery' : 'deliveries'}</Text> : null}
      </View>
      {sub.schedule ? <Text style={[styles.note, type.body]}>{sub.schedule}</Text> : null}
      {sub.canPause ? <OrderButton label={busy ? 'Updating plan…' : paused ? 'Resume plan' : 'Pause plan'}
        icon={paused ? 'play-outline' : 'pause-outline'} tone={paused ? 'primary' : undefined} disabled={actionsDisabled} onPress={onToggle} />
        : status === 'completed' && sub.canRebook ? <OrderButton label="Book again" icon="arrow-forward" tone="primary" onPress={onRebook} /> : null}
    </Animated.View> : null}
  </View>;
}

export function OneTimeOrderCard({ order, today, onCancel, busy, actionsDisabled }) {
  const type = useHomeType();
  const title = order.productName || milkNames[order.product] || 'MilkBee order';
  const canCancel = ['confirmed', 'pending'].includes(order.status) && !order.codCollected && order.date > today;
  const payment = order.codCollected ? 'Paid on delivery'
    : ['confirmed', 'pending'].includes(order.status) ? 'Cash on delivery' : 'Order total';
  const quantity = order.quantity == null ? null : order.marketplaceLines?.length
    ? countLabel(order.quantity, 'pack') : `${order.quantity} L`;
  return <View style={[styles.card, styles.oneTime]}>
    <CardHeading icon="bag-handle-outline" title={title} subtitle={quantity} status={order.status} />
    <CardSummary icon="calendar-outline" label={dateLabel(order.date, today)} detail={order.deliveryWindow} total={order.total} totalLabel={payment} />
    {order.address ? <View style={styles.address}>
      <Ionicons name="location-outline" size={16} color={C.forest} aria-hidden accessible={false} />
      <Text style={[styles.addressText, type.body]}>{order.address}</Text>
    </View> : null}
    <View style={styles.orderFooter}>
      <Text style={[styles.reference, type.body]}>{order.id}</Text>
      {canCancel ? <OrderButton label={busy ? 'Cancelling…' : 'Cancel order'} disabled={actionsDisabled} tone="destructive" onPress={onCancel} /> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 18 },
  openCard: { borderColor: C.forestAccent },
  selectPlan: { padding: 13, gap: 11, borderRadius: 17 },
  oneTime: { padding: 13, gap: 11 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 152, flex: 1 },
  cardIcon: { width: 41, height: 41, borderRadius: 13, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { fontSize: 19, color: C.ink, letterSpacing: -0.35 },
  note: { color: C.muted, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 24, paddingHorizontal: 8, paddingVertical: 5, maxWidth: '100%' },
  statusText: { fontSize: 12, flexShrink: 1 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, borderRadius: 12, padding: 10,
    backgroundColor: C.sage },
  summaryLine: { flexDirection: 'row', flex: 1, gap: 6, alignItems: 'center', minWidth: 125 },
  summaryTitle: { fontSize: 14, color: C.ink },
  totalBlock: { marginLeft: 'auto', alignItems: 'flex-end', flexShrink: 1, maxWidth: '100%' },
  total: { fontSize: 23, letterSpacing: -0.45, color: C.forest },
  disclosure: { alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row', minHeight: 21, gap: 8 },
  disclosureLabel: { color: C.forest, fontSize: 13, flexShrink: 1 },
  planDetails: { borderTopWidth: 1, borderColor: C.line, padding: 13, gap: 9 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  fact: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, paddingVertical: 6, paddingHorizontal: 8,
    borderRadius: 8, color: C.ink, fontSize: 13 },
  address: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  addressText: { flex: 1, color: C.muted, fontSize: 13, lineHeight: 18 },
  orderFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 7,
    borderTopWidth: 1, borderColor: C.line, paddingTop: 9 },
  reference: { flexShrink: 1, color: C.muted, fontSize: 11 },
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6,
    borderWidth: 1, borderColor: C.line, borderRadius: 11, paddingVertical: 6, paddingHorizontal: 11,
    backgroundColor: C.card, maxWidth: '100%' },
  primaryButton: { backgroundColor: C.forest, borderColor: C.forest },
  goldButton: { backgroundColor: C.gold, borderColor: C.gold },
  destructiveButton: { backgroundColor: C.errorTint, borderColor: C.errorTint },
  buttonLabel: { fontSize: 13, flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.55 }
});
