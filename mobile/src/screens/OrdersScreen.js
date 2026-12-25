import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../api/client';
import DeliveryGoals from '../components/DeliveryGoals';
import DeliveryTracking from '../components/DeliveryTracking';
import { OneTimeOrderCard, OrderButton, OrderStatus, SubscriptionHistoryCard } from '../components/OrderCards';
import { deliveryLabel } from '../components/Storefront';
import VacationModal from '../components/VacationModal';
import { useAuth } from '../context/AuthContext';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';
import { Alert } from '../utils/alerts';
import { addDeliveryDays, deliveryDate } from '../utils/dates';
import { useHomeMotion } from '../utils/homeMotion';

const sections = [['deliveries', 'Deliveries'], ['subscriptions', 'Subscriptions'], ['orders', 'One-time orders']];
const maxWidth = 1080;
const newestFirst = (first, second) => (second.createdAt || second.date || second.startDate || '')
  .localeCompare(first.createdAt || first.date || first.startDate || '');
const startPlan = () => router.navigate({ pathname: '/plans', params: {
  product: '', plan: '', quantity: '', selection: String(Date.now())
} });

function DeliveryCalendar({ schedule, day, onSelect, onWeek, loading, busy, onToggle }) {
  const type = useHomeType();
  const range = schedule.length ? `${deliveryLabel(schedule[0].date)} – ${deliveryLabel(schedule.at(-1).date)}` : null;
  const dayStatus = day?.isPaused ? 'paused' : day?.hasScheduledDelivery ? 'scheduled' : null;
  return <View style={styles.calendarPanel}>
    <View style={styles.calendarHeader}>
      <View style={styles.headingCopy}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, type.display]}>Delivery calendar</Text>
        {range ? <Text style={[styles.meta, type.body]}>{range}</Text> : null}
      </View>
      <View style={styles.weekActions}>
        {[[-1, 'Previous week', 'chevron-back'], [1, 'Next week', 'chevron-forward']].map(([offset, label, icon]) =>
          <Pressable key={offset} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: loading }}
            disabled={loading} onPress={() => onWeek(offset)}
            style={({ pressed }) => [styles.weekButton, pressed && styles.pressed, loading && styles.disabled]}>
            <Ionicons name={icon} size={17} color={C.forest} aria-hidden accessible={false} />
          </Pressable>)}
      </View>
    </View>
    {loading ? <ActivityIndicator accessibilityLabel="Loading deliveries" color={C.forest} style={styles.calendarLoader} /> : <>
      <View style={styles.calendarStrip}>
        {schedule.map(date => {
          const active = day?.date === date.date;
          return <Pressable key={date.date} accessibilityRole="button" aria-pressed={active}
            accessibilityLabel={`${date.dayName}, ${date.dayNumber} ${date.monthName}${date.isPaused ? ', paused' : date.hasScheduledDelivery ? ', delivery scheduled' : ''}`}
            onPress={() => onSelect(date)} style={({ pressed }) => [styles.dayChip, date.isPaused && styles.dayChipPaused,
              active && styles.dayChipSelected, pressed && styles.pressed]}>
            <Text style={[styles.dayName, type.strong, active && styles.onForest]}>{date.dayName}</Text>
            <Text style={[styles.dayNumber, type.display, active && styles.onForest]}>{date.dayNumber}</Text>
            <View style={[styles.dayDot, date.isPaused && styles.pausedDot, date.hasScheduledDelivery && styles.scheduledDot,
              active && (date.isPaused || date.hasScheduledDelivery) && styles.selectedDot]} />
          </Pressable>;
        })}
      </View>
      {day ? <View style={styles.dayPanel}>
        <View style={styles.dayHeading}>
          <Text style={[styles.dayTitle, type.display]}>{deliveryLabel(day.date)}</Text>
          {dayStatus ? <OrderStatus status={dayStatus} /> : null}
        </View>
        {day.items.length ? day.items.map(item => {
          const key = item.subId || item.orderId;
          const details = [item.quantityLabel || `${item.quantity} L`, item.deliveryWindow || item.slot,
            item.marketplace ? null : item.bottlePref === 'pouch' ? 'Pouch' : 'Glass bottle'].filter(Boolean).join(' · ');
          return <View key={key} style={styles.deliveryRow}>
            <View style={styles.deliveryHeader}>
              <View style={styles.deliveryIdentity}>
                <View style={styles.deliveryIcon}><Ionicons name={item.type === 'subscription' ? 'repeat-outline' : 'bag-handle-outline'}
                  size={16} color={C.forest} aria-hidden accessible={false} /></View>
                <View style={styles.headingCopy}>
                  <Text style={[styles.deliveryName, type.strong]}>{item.productName || 'MilkBee delivery'}</Text>
                  <Text style={[styles.meta, type.body]}>{details}</Text>
                </View>
              </View>
              <OrderStatus status={item.status} />
            </View>
            {item.canPause ? <OrderButton label={busy === key ? 'Updating delivery…' : item.status === 'paused' ? 'Resume delivery' : 'Pause delivery'}
              icon={item.status === 'paused' ? 'play-outline' : 'pause-outline'} disabled={Boolean(busy)} onPress={() => onToggle(day.date, item)} /> : null}
          </View>;
        }) : <Text style={[styles.meta, type.body]}>No deliveries on this date.</Text>}
      </View> : null}
    </>}
  </View>;
}

function EmptyOrders({ section }) {
  const type = useHomeType();
  const plans = section === 'subscriptions';
  return <View style={styles.empty}>
    <View style={styles.emptyIcon}><Ionicons name={plans ? 'repeat-outline' : 'bag-handle-outline'} size={23} color={C.forest} aria-hidden accessible={false} /></View>
    <Text style={[styles.emptyTitle, type.display]}>{plans ? 'No subscriptions yet' : 'No one-time orders yet'}</Text>
    <OrderButton label={plans ? 'Choose a plan' : 'Browse the shop'} icon="arrow-forward"
      onPress={plans ? startPlan : () => router.navigate('/shop')} />
  </View>;
}

export default function OrdersScreen() {
  const account = useAuth();
  return <OrdersContent key={account.profile?.id || (account.canOrder ? 'demo' : 'guest')} account={account} />;
}

function OrdersContent({ account }) {
  const params = useLocalSearchParams();
  const requestedDate = typeof params.deliveryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.deliveryDate)
    ? params.deliveryDate : undefined;
  const { canOrder, profile, refreshUser, loading: accountLoading } = account;
  const type = useHomeType();
  const motion = useHomeMotion();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const wide = (width - insets.left - insets.right) / fontScale >= 800;
  const today = deliveryDate();
  const [section, setSection] = useState('deliveries');
  const [schedule, setSchedule] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [claiming, setClaiming] = useState('');
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showVacationModal, setShowVacationModal] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const [openPlan, setOpenPlan] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState('');
  const [calendarChoice, setCalendarChoice] = useState(null);
  const latestRequest = useRef(0);
  const latestClaim = useRef(0);
  const appliedDate = useRef(null);
  const pending = useRef(false);
  const reloadCurrent = useRef(null);
  const calendarStart = calendarChoice?.booking === requestedDate && calendarChoice?.from
    ? calendarChoice.from : requestedDate || today;

  useFocusEffect(useCallback(() => {
    if (!requestedDate) return;
    appliedDate.current = null;
    setCalendarChoice(null);
    setSection('deliveries');
  }, [requestedDate]));

  const loadData = useCallback(async () => {
    if (!canOrder) return;
    const request = ++latestRequest.current;
    const claim = latestClaim.current;
    try {
      const [deliveryResult, planResult, orderResult, goalResult] = await Promise.all([
        api.getDeliveries(7, calendarStart), api.getSubscriptions('customer'), api.getOrders('customer'), api.getDeliveryGoals()
      ]);
      if (request !== latestRequest.current) return;
      const days = deliveryResult.schedule;
      const target = requestedDate !== appliedDate.current ? requestedDate : null;
      appliedDate.current = requestedDate;
      setSchedule(days);
      setSelectedDay(current => days.find(day => day.date === target) || days.find(day => day.date === current?.date) ||
        days.find(day => day.hasScheduledDelivery) || days[0]);
      setSubscriptions([...planResult.subscriptions].sort(newestFirst));
      setOrders([...orderResult.orders].sort(newestFirst));
      if (claim === latestClaim.current) setGoals(goalResult.goals);
      setLoadError('');
      setLoaded(true);
    } catch (error) {
      if (request === latestRequest.current) setLoadError(error.message);
    } finally {
      if (request === latestRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [calendarStart, canOrder, requestedDate]);

  useFocusEffect(useCallback(() => {
    reloadCurrent.current = loadData;
    void loadData();
    return () => {
      reloadCurrent.current = null;
      latestRequest.current++;
    };
  }, [loadData]));

  function selectSection(next) {
    if (section === next) return;
    setFeedback(null);
    setSection(next);
  }

  function showWeek(offset) {
    latestRequest.current++;
    setLoading(true);
    setCalendarChoice({ booking: requestedDate, from: addDeliveryDays(calendarStart, offset * 7) });
  }

  function refresh() {
    setRefreshing(true);
    void loadData();
  }

  async function updateBooking(id, update) {
    if (pending.current) return;
    pending.current = true;
    setBusy(id);
    setFeedback(null);
    try {
      const result = await update();
      setFeedback({ message: result.message });
      await reloadCurrent.current?.();
    } catch (error) {
      setFeedback({ message: error.message || 'Could not update the booking. Try again.', error: true });
    } finally {
      pending.current = false;
      setBusy('');
    }
  }

  async function claimGoal(id) {
    setClaiming(id);
    try {
      const result = await api.claimDeliveryGoal(id);
      latestClaim.current++;
      setGoals(result.goals);
      await refreshUser();
    } catch (error) {
      Alert.alert('Could not claim reward', error.message);
    } finally {
      setClaiming('');
    }
  }

  function cancelOrder(order) {
    Alert.alert('Cancel order', 'Cancel this scheduled delivery?', [
      { text: 'Keep order', style: 'cancel' },
      { text: 'Cancel order', style: 'destructive', onPress: () => updateBooking(order.id, () => api.cancelOrder(order.id)) }
    ]);
  }

  return <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
    {focused ? <StatusBar style="dark" /> : null}
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <View style={styles.headerInner}>
        <View style={styles.headerIcon}><Ionicons name="receipt-outline" size={21} color={C.forest} aria-hidden accessible={false} /></View>
        <Text accessibilityRole="header" style={[styles.title, type.display]}>Orders</Text>
        {canOrder ? <OrderButton label="Vacation" icon="airplane-outline" tone="gold" onPress={() => setShowVacationModal(true)} /> : null}
      </View>
      {canOrder ? <View accessibilityLabel="Order sections" style={styles.sectionTabs}>
        {sections.map(([id, title]) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={title}
          aria-pressed={section === id} onPress={() => selectSection(id)}
          style={({ pressed }) => [styles.tab, section === id && styles.activeTab, pressed && styles.pressed]}>
          <Text style={[styles.tabText, type.strong, section === id && styles.activeTabText]}>{title}</Text>
        </Pressable>)}
      </View> : null}
    </View>
    {!canOrder ? <View style={styles.guest}>
      {accountLoading ? <ActivityIndicator accessibilityLabel="Loading orders" color={C.forest} /> : <View style={styles.empty}>
        <View style={styles.emptyIcon}><Ionicons name="receipt-outline" size={23} color={C.forest} aria-hidden accessible={false} /></View>
        <Text style={[styles.emptyTitle, type.display]}>See your orders and deliveries</Text>
        <OrderButton label="Sign in" icon="arrow-forward" tone="primary" onPress={() => router.navigate('/auth')} />
      </View>}
    </View> : <ScrollView key={section} contentContainerStyle={styles.content} style={styles.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.forest} colors={[C.forest]} />}>
      {loadError ? <View style={[styles.notice, styles.errorNotice]}>
        <Text accessibilityRole="alert" style={[styles.error, type.body]}>{loadError}</Text>
        <OrderButton label="Try again" icon="refresh-outline" onPress={loadData} />
      </View> : null}
      {feedback?.message ? <Text accessibilityRole={feedback.error ? 'alert' : undefined} accessibilityLiveRegion="polite"
        style={[styles.notice, feedback.error ? [styles.errorNotice, styles.error] : styles.success, type.strong]}>{feedback.message}</Text> : null}
      {section === 'deliveries' ? <View style={[styles.deliveryLayout, wide && styles.deliveryLayoutWide]}>
        <View style={wide && styles.calendarColumn}>
          <DeliveryCalendar schedule={schedule} day={selectedDay} onSelect={setSelectedDay} onWeek={showWeek} loading={loading}
            busy={busy} onToggle={(date, item) => updateBooking(item.subId,
              () => api.toggleDeliveryDate(date, item.subId, item.status === 'paused' ? 'scheduled' : 'paused'))} />
        </View>
        <View style={wide && styles.sidebar}>
          <DeliveryTracking key={profile?.id || 'demo'} onDeliveryChanged={loadData} />
          <DeliveryGoals goals={goals} onClaim={claimGoal} claiming={claiming} />
        </View>
      </View> : !loaded ? !loadError && <ActivityIndicator accessibilityLabel="Loading order history" color={C.forest} />
        : section === 'subscriptions' ? <>
          <View style={styles.listHeading}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, type.display]}>Your subscriptions</Text>
            {subscriptions.length ? <OrderButton label="New plan" icon="add-outline" onPress={startPlan} /> : null}
          </View>
          {subscriptions.length ? <View style={[styles.list, wide && styles.grid]}>
            {subscriptions.map(sub => <View key={sub.id} style={wide && styles.gridCell}>
              <SubscriptionHistoryCard sub={sub} today={today} open={openPlan === sub.id} motion={motion} busy={busy === sub.id}
                actionsDisabled={Boolean(busy)} onSelect={() => setOpenPlan(value => value === sub.id ? null : sub.id)}
                onToggle={() => updateBooking(sub.id, () => api.toggleSubscription(sub.id, sub.status === 'active' ? 'paused' : 'active'))}
                onRebook={() => router.navigate({ pathname: '/plans', params: {
                  product: sub.product, plan: sub.plan, quantity: sub.quantity, selection: String(Date.now())
                } })} />
            </View>)}
          </View> : <EmptyOrders section={section} />}
        </> : <>
          <Text accessibilityRole="header" style={[styles.sectionTitle, type.display]}>One-time orders</Text>
          {orders.length ? <View style={[styles.list, wide && styles.grid]}>
            {orders.map(order => <View key={order.id} style={wide && styles.gridCell}>
              <OneTimeOrderCard order={order} today={today} busy={busy === order.id} actionsDisabled={Boolean(busy)} onCancel={() => cancelOrder(order)} />
            </View>)}
          </View> : <EmptyOrders section={section} />}
        </>}
    </ScrollView>}
    <VacationModal visible={showVacationModal} onClose={() => setShowVacationModal(false)} onVacationSet={() => { setFeedback(null); void loadData(); }} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  header: { backgroundColor: C.paper, borderBottomWidth: 1, borderColor: C.line },
  headerInner: { width: '100%', maxWidth, alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    gap: 9, paddingHorizontal: 13, paddingBottom: 6, minHeight: 49 },
  headerIcon: { width: 39, height: 39, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  title: { flex: 1, color: C.ink, fontSize: 26, letterSpacing: -0.65 },
  sectionTabs: { width: '100%', maxWidth, alignSelf: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 13, paddingBottom: 8 },
  tab: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 11,
    paddingHorizontal: 4, paddingVertical: 5, borderColor: C.line, backgroundColor: C.card },
  activeTab: { borderColor: C.forestAccent, backgroundColor: C.sage },
  tabText: { fontSize: 13, color: C.forest, textAlign: 'center' },
  activeTabText: { color: C.ink },
  onForest: { color: C.onForest },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth, alignSelf: 'center', padding: 13, paddingBottom: 23, gap: 12 },
  sectionTitle: { color: C.ink, fontSize: 23, letterSpacing: -0.45, flexShrink: 1 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7 },
  list: { gap: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  gridCell: { width: '49%', minWidth: 0 },
  guest: { width: '100%', maxWidth: 450, alignSelf: 'center', padding: 14 },
  empty: { padding: 15, borderRadius: 17, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, gap: 10 },
  emptyIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: C.ink, fontSize: 20 },
  deliveryLayout: { gap: 12 },
  deliveryLayoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  calendarColumn: { flex: 1.45, minWidth: 0 },
  sidebar: { flex: 1, minWidth: 0 },
  calendarPanel: { borderWidth: 1, borderRadius: 17, borderColor: C.line, backgroundColor: C.card, padding: 10, gap: 11 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 },
  headingCopy: { flex: 1, minWidth: 0, gap: 3 },
  meta: { color: C.muted, fontSize: 13, lineHeight: 17 },
  weekActions: { flexDirection: 'row', gap: 4 },
  weekButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderRadius: 11, borderColor: C.line, backgroundColor: C.paper },
  calendarLoader: { minHeight: 68 },
  calendarStrip: { flexDirection: 'row', gap: 3 },
  dayChip: { flex: 1, minWidth: 0, minHeight: 61, borderRadius: 10, borderWidth: 1, borderColor: C.line,
    backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, gap: 2 },
  dayChipPaused: { backgroundColor: C.gold, borderColor: C.gold },
  dayChipSelected: { backgroundColor: C.forest, borderColor: C.forest },
  dayName: { fontSize: 10, color: C.muted },
  dayNumber: { fontSize: 18, color: C.forest },
  dayDot: { width: 5, height: 5, borderRadius: 3 },
  pausedDot: { backgroundColor: C.onGold },
  scheduledDot: { backgroundColor: C.forestAccent },
  selectedDot: { backgroundColor: C.gold },
  dayPanel: { borderRadius: 12, padding: 9, gap: 8, backgroundColor: C.sage },
  dayHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  dayTitle: { color: C.ink, fontSize: 17 },
  deliveryRow: { backgroundColor: C.card, padding: 8, borderRadius: 10, gap: 7 },
  deliveryHeader: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 5 },
  deliveryIdentity: { flex: 1, minWidth: 155, flexDirection: 'row', alignItems: 'center', gap: 7 },
  deliveryIcon: { backgroundColor: C.sage, borderRadius: 9, width: 31, height: 31, alignItems: 'center', justifyContent: 'center' },
  deliveryName: { color: C.ink, fontSize: 14 },
  notice: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, padding: 10, borderRadius: 11, gap: 7 },
  errorNotice: { backgroundColor: C.errorTint, borderColor: C.errorTint },
  error: { color: C.error, fontSize: 14 },
  success: { color: C.forest, fontSize: 14, backgroundColor: C.sage, borderColor: C.sage },
  pressed: { opacity: 0.74 },
  disabled: { opacity: 0.5 }
});
