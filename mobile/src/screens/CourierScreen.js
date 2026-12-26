import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ActivityIndicator, AppState, FlatList, Image, Linking, Platform, ScrollView,
  Text, View, useWindowDimensions } from 'react-native';
import FormInput from '../components/FormInput';
import { router, useFocusEffect } from 'expo-router';
import { useFonts } from 'expo-font';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { callCustomer, dialNumber, destination, openMaps } from '../utils/deliveryLinks';
import { Alert } from '../utils/alerts';
import { deliveryLabel, money } from '../components/Storefront';
import { backToAccount } from '../components/StaffScreen';
import { useAdminLayout } from '../components/AdminUI';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { addDeliveryDays, deliveryDate } from '../utils/dates';
import { canQueue, sendCourierUpdate, syncCourierQueue } from '../utils/courierQueue';
import { checkSharing, retryStop, startSharing, stopSharing, subscribeToSharing } from '../utils/courierLocation';
import { homeFonts, HomeFontsReady, useHomeType } from '../theme/homeDesign';
import { DriverButton, DriverSheet, DriverStopRow, driverStatus, isPending } from '../components/DriverUI';
import { driverColors as C, driverStyles as s } from '../theme/driverDesign';

const sameStop = (a, b) => a.id === b.id && a.type === b.type;
const stopKey = stop => stop.type + ':' + stop.id;
const issueReasons = ['Gate locked or access denied', 'Customer unavailable', 'Road or address inaccessible',
  'Incorrect address', 'Customer requested postponement'];
const serviceTime = value => new Date(value).toLocaleTimeString('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit'
});

export default function CourierScreen(props) {
  const [fontsLoaded] = useFonts(homeFonts);
  return <HomeFontsReady.Provider value={fontsLoaded}><DriverPanel {...props} /></HomeFontsReady.Provider>;
}

const ROUTE_KEY = '@daily_milk_courier_route';
const STORAGE_OFFLINE_QUEUE_KEY = '@daily_milk_courier_offline_queue';

function DriverPanel({ selectedDriver, initialDay = 0, adminView = false }) {
  const { width: windowWidth } = useWindowDimensions();
  const { contentWidth } = useAdminLayout();
  const width = adminView ? contentWidth : windowWidth;
  const wide = width >= 820;
  const insets = useSafeAreaInsets();
  const type = useHomeType();
  const scroll = useRef(null);
  const detailOffset = useRef(0);
  const { profile, authStatus } = useAuth();
  const owner = authStatus?.mode === 'demo' ? 'demo' : profile?.id;
  const queueKey = owner === 'demo' ? STORAGE_OFFLINE_QUEUE_KEY : STORAGE_OFFLINE_QUEUE_KEY + ':' + owner;
  const canChooseDriver = authStatus?.mode === 'demo' || profile?.role === 'admin';
  const requestedDriver = canChooseDriver ? selectedDriver : '';
  const [courierDay, setCourierDay] = useState(0);
  const day = adminView ? initialDay : courierDay;
  const setDay = value => {
    if (adminView) router.setParams({ day: String(value) });
    else setCourierDay(value);
  };
  const [serviceDay, setServiceDay] = useState(() => deliveryDate());
  const targetDate = day ? addDeliveryDays(serviceDay, day) : serviceDay;
  const routeKey = [ROUTE_KEY, owner, canChooseDriver ? requestedDriver : profile?.driverId, targetDate].join(':');
  const canShare = authStatus?.mode === 'demo' || profile?.role === 'courier';
  const [drivers, setDrivers] = useState([]);
  const [driverError, setDriverError] = useState('');
  const [fleetLoading, setFleetLoading] = useState(false);
  const [showFleet, setShowFleet] = useState(false);
  const [fleetAttempt, setFleetAttempt] = useState(0);

  const [routeInfo, setRouteInfo] = useState(null);
  const [stops, setStops] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [routeError, setRouteError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [showCash, setShowCash] = useState(false);
  const [showTrackingHelp, setShowTrackingHelp] = useState(false);
  const selection = useRef(null);
  const routeVersion = useRef(0);
  const [actionLoading, setActionLoading] = useState(false);
  const [tracking, setTracking] = useState({});
  const [sharingBusy, setSharingBusy] = useState(false);
  const saving = useRef(false);
  const syncing = useRef(null);
  const [refreshing, setRefreshing] = useState(false);

  // Skip / Issue Modal state
  const [showSkipModal, setShowSkipModal] = useState(false);
  const [skipReason, setSkipReason] = useState('');
  const [customReason, setCustomReason] = useState('');

  // Route Overview Modal state
  const [showOverviewModal, setShowOverviewModal] = useState(false);

  // Offline queue state
  const [offlineQueue, setOfflineQueue] = useState([]);

  const installRoute = useCallback((route, queued = []) => {
    setRouteInfo(route);
    const visibleStops = route.stops.map(stop => queued.filter(entry => entry.id === stop.id && entry.type === stop.type
      && (!entry.driverId || entry.driverId === route.driverId)
      && (!entry.date || entry.date === route.targetDate)).reduce((current, entry) => ({
        ...current,
        status: entry.status || current.status,
        codCollected: entry.codCollected ?? current.codCollected,
        skipReason: entry.reason || current.skipReason,
        completedAt: entry.status === 'delivered' ? entry.timestamp : current.completedAt
      }), stop));
    setStops(visibleStops);
    const selected = selection.current?.date === route.targetDate
      ? visibleStops.findIndex(stop => stop.id === selection.current.id && stop.type === selection.current.type) : -1;
    const first = visibleStops.findIndex(isPending);
    setCurrentIndex(selected >= 0 ? selected : Math.max(0, first));
  }, []);

  const loadRoute = useCallback(async ({ signal } = {}) => {
    if (!owner) return;
    if (syncing.current || saving.current) return false;
    let finished;
    syncing.current = new Promise(resolve => { finished = resolve; });
    const version = ++routeVersion.current;
    let queue = [];
    try {
      queue = JSON.parse(await AsyncStorage.getItem(queueKey) || '[]');
      if (!signal?.aborted) {
        void retryStop().catch(() => {});
        queue = await syncCourierQueue(queue, api.syncOfflineQueue,
          remaining => AsyncStorage.setItem(queueKey, JSON.stringify(remaining)));
      }
      if (version !== routeVersion.current || signal?.aborted) return;
      setOfflineQueue(queue);
      setSyncError('');
      const route = await api.getCourierRoute(targetDate, requestedDriver, signal);
      if (version !== routeVersion.current || signal?.aborted) return;
      await AsyncStorage.setItem(routeKey, JSON.stringify(route)).catch(() => {});
      if (version !== routeVersion.current || signal?.aborted) return;
      if (!saving.current) installRoute(route, queue.filter(entry => !entry.rejected));
      setRouteError('');
    } catch (error) {
      if (version !== routeVersion.current || signal?.aborted) return;
      setOfflineQueue(queue);
      const offline = canQueue(error);
      setRouteError(offline ? 'Could not reach dispatch. Showing the last saved route when available.' : error.message);
      if (offline) {
        const saved = await AsyncStorage.getItem(routeKey).catch(() => null);
        if (saved && version === routeVersion.current && !signal?.aborted && !saving.current) {
          try { installRoute(JSON.parse(saved), queue.filter(entry => !entry.rejected)); } catch { setStops([]); }
        }
      } else {
        setRouteInfo(null);
        setStops([]);
      }
    } finally {
      syncing.current = null;
      finished();
      if (version === routeVersion.current && !signal?.aborted) setLoading(false);
    }
    return true;
  }, [owner, queueKey, routeKey, installRoute, requestedDriver, targetDate]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    let timer;
    let running = false;
    const syncRoute = async () => {
      if (running || controller.signal.aborted || AppState.currentState === 'background') return;
      clearTimeout(timer);
      running = true;
      setServiceDay(deliveryDate());
      const loaded = await loadRoute({ signal: controller.signal });
      running = false;
      if (!controller.signal.aborted) timer = setTimeout(syncRoute, loaded === false ? 500 : 15_000);
    };
    void syncRoute();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void checkSharing().catch(() => {});
        void syncRoute();
      }
      else clearTimeout(timer);
    });
    return () => {
      controller.abort();
      clearTimeout(timer);
      listener.remove();
    };
  }, [loadRoute]));
  useEffect(() => {
    if (!canChooseDriver || !showFleet) return;
    const controller = new AbortController();
    api.getAdminDrivers(controller.signal).then(result => {
      if (!controller.signal.aborted) setDrivers(result.drivers);
    }).catch(error => {
      if (!controller.signal.aborted) setDriverError(error.message);
    }).finally(() => {
      if (!controller.signal.aborted) setFleetLoading(false);
    });
    return () => controller.abort();
  }, [canChooseDriver, showFleet, fleetAttempt]);
  useEffect(() => subscribeToSharing(setTracking), []);
  useEffect(() => {
    if (!tracking.session || !owner) return;
    if (tracking.session.owner !== owner || (routeInfo?.driverId === tracking.session.driverId
        && routeInfo.targetDate === tracking.session.date && !stops.some(isPending))) {
      stopSharing().catch(() => {});
    }
  }, [tracking.session, owner, routeInfo, stops]);

  async function toggleSharing() {
    setSharingBusy(true);
    try {
      if (tracking.session) await stopSharing();
      else await startSharing(routeInfo, owner);
    } catch (error) {
      if (error.settings && Platform.OS !== 'web') {
        Alert.alert('Location sharing', error.message, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open settings', onPress: () => Linking.openSettings().catch(() =>
            Alert.alert('Location sharing', 'Open device settings and allow precise location for MilkBee.')) }
        ]);
      } else Alert.alert('Location sharing', error.message);
    } finally {
      setSharingBusy(false);
    }
  }

  const clearReviewedUpdates = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await syncing.current;
      const queue = JSON.parse(await AsyncStorage.getItem(queueKey) || '[]').filter(entry => !entry.rejected);
      await AsyncStorage.setItem(queueKey, JSON.stringify(queue));
      setOfflineQueue(queue);
      setSyncError('');
    } catch {
      setSyncError('Could not clear reviewed updates on this device.');
    } finally {
      saving.current = false;
    }
  };

  const queueOfflineAction = async action => {
    const queue = JSON.parse(await AsyncStorage.getItem(queueKey) || '[]');
    queue.push(action);
    await AsyncStorage.setItem(queueKey, JSON.stringify(queue));
    setOfflineQueue(queue);
  };

  async function saveCourierAction(stop, patch) {
    if (!owner || saving.current || routeInfo?.targetDate !== deliveryDate()) return null;
    saving.current = true;
    setActionLoading(true);
    const payload = { type: stop.type, id: stop.id, date: routeInfo.targetDate, driverId: routeInfo.driverId,
      timestamp: new Date().toISOString(), ...patch };
    try {
      await syncing.current;
      const queue = JSON.parse(await AsyncStorage.getItem(queueKey) || '[]');
      if (queue.some(entry => sameStop(entry, stop) && entry.date === payload.date && !entry.rejected)) {
        await queueOfflineAction(payload);
      } else {
        try {
          await sendCourierUpdate(payload, api.updateDeliveryStatus);
        } catch (error) {
          if (!canQueue(error)) {
            setActionError(error.message);
            return null;
          }
          await queueOfflineAction(payload);
        }
      }
      setActionError('');
      return payload;
    } catch {
      setActionError('Could not save the update. Check device storage and try again.');
      return null;
    } finally {
      saving.current = false;
      setActionLoading(false);
    }
  }

  const [actionError, setActionError] = useState('');
  const [stopFilter, setStopFilter] = useState('All');
  const selectStop = (item, index, reveal = false) => {
    selection.current = { id: item.id, type: item.type, date: targetDate };
    setCurrentIndex(index);
    setActionError('');
    setShowOverviewModal(false);
    if (reveal && !wide) scroll.current?.scrollTo({ y: detailOffset.current, animated: false });
  };

  async function recordStop(patch) {
    const stop = stops[currentIndex];
    if (!stop || !actionable) return;
    const saved = await saveCourierAction(stop, patch);
    if (!saved) return;
    const update = item => sameStop(item, stop) ? {
      ...item,
      ...(patch.codCollected ? { codCollected: true } : {}),
      ...(patch.status ? { status: patch.status, skipReason: patch.reason || '',
        completedAt: patch.status === 'delivered' ? saved.timestamp : null } : {})
    } : item;
    setStops(items => items.map(update));
    if (!patch.status) return;
    setShowSkipModal(false);
    const next = stops.findIndex((item, index) => index > currentIndex && isPending(item));
    const earlier = stops.findIndex(item => !sameStop(item, stop) && isPending(item));
    const index = next >= 0 ? next : earlier;
    if (index >= 0) selectStop(stops[index], index, true);
  }

  const ready = routeInfo?.targetDate === targetDate;
  const currentStop = ready ? stops[currentIndex] : null;
  const pending = ready ? stops.filter(isPending).length : 0;
  const delivered = ready ? stops.filter(stop => stop.status === 'delivered').length : 0;
  const paused = ready ? stops.filter(stop => stop.status === 'paused').length : 0;
  const total = ready ? stops.length : 0;
  const issues = total - pending - delivered - paused;
  const progress = total > paused ? Math.round((delivered + issues) / (total - paused) * 100) : 0;
  const actionable = currentStop && isPending(currentStop) && targetDate === serviceDay;
  const cashStops = ready ? stops.filter(stop => stop.isCOD) : [];
  const cashCollected = cashStops.filter(stop => stop.codCollected).reduce((sum, stop) => sum + Number(stop.amountToCollect || 0), 0);
  const cashDue = cashStops.filter(stop => !stop.codCollected && isPending(stop)).reduce((sum, stop) => sum + Number(stop.amountToCollect || 0), 0);
  const waiting = offlineQueue.filter(entry => !entry.rejected).length;
  const rejected = offlineQueue.filter(entry => entry.rejected);
  const needsCash = currentStop?.isCOD && isPending(currentStop) && !currentStop.codCollected && currentStop.amountToCollect > 0;
  const status = currentStop ? driverStatus(currentStop) : null;
  const canTrack = canShare && (tracking.session || (ready && routeInfo.driverId && day === 0 && pending > 0));
  const canNavigate = destination(currentStop);
  const dateLabel = deliveryLabel(targetDate);
  const loadPending = loading || (!ready && !routeError);

  const refresh = async () => {
    if (refreshing || saving.current) return;
    setRefreshing(true);
    await syncing.current;
    await loadRoute();
    setRefreshing(false);
  };

  const openFleet = () => {
    setFleetLoading(true);
    setDriverError('');
    setFleetAttempt(value => value + 1);
    setShowFleet(true);
  };

  const changeDay = value => {
    setActionError('');
    setRouteError('');
    setDay(value);
  };

  const openIssue = () => {
    setSkipReason('');
    setCustomReason('');
    setActionError('');
    setShowSkipModal(true);
  };

  const filteredStops = ready ? stops.map((stop, index) => ({ stop, index })).filter(({ stop }) =>
    stopFilter === 'All' || driverStatus(stop).label === stopFilter) : [];

  const openItinerary = () => {
    setStopFilter('All');
    setShowOverviewModal(true);
  };

  const assignment = ready ? [routeInfo.vanId, routeInfo.driverName].filter(Boolean).join('  ·  ') : '';
  const connection = routeError ? 'Dispatch unavailable' : rejected.length ? 'Review required'
    : waiting ? 'Updates queued' : ready ? 'Route synced' : 'Connecting';
  const trackingText = sharingBusy ? (tracking.session ? 'Stopping…' : 'Requesting location access…') : tracking.session
    ? tracking.message || (tracking.lastFixAt ? 'GPS updated ' + serviceTime(tracking.lastFixAt) : 'Waiting for GPS')
    : tracking.message || 'Off';

  return <View style={s.screen}>
    {!adminView ? <>
      <StatusBar style="dark" />
      <View style={[s.topBar, { paddingTop: insets.top + 8, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
        <DriverButton icon="arrow-back-outline" label="Back" iconOnly onPress={backToAccount} />
        <View style={s.brand}>
          <Image source={require('../../assets/milkbee-icon.png')} style={s.logo} accessible={false} />
          <View>
            <Text style={[s.brandName, type.display]}>MilkBee</Text>
            <Text style={[s.small, type.body]}>Driver workspace</Text>
          </View>
        </View>
        <DriverButton icon="refresh-outline" label="Refresh route" iconOnly busy={refreshing} disabled={actionLoading} onPress={refresh} />
      </View>
    </> : null}

    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[
      s.page, { paddingHorizontal: wide ? 32 : 16, paddingBottom: insets.bottom + 28 }
    ]}>
      <View style={[s.hero, wide && s.heroWide]}>
        <View style={[s.heroMain, wide && s.grow]}>
          <View style={s.heroMeta}>
            <View style={s.heroTag}><Ionicons name="calendar-outline" size={15} color={C.gold} />
              <Text style={[s.heroTagText, type.strong]}>{dateLabel}</Text></View>
            <Text accessibilityLiveRegion="polite" style={[s.heroMuted, type.body]}>
              <Text style={{ color: routeError || waiting || rejected.length ? C.gold : C.lime }}>●</Text> {connection}
            </Text>
          </View>
          <Text accessibilityRole="header" style={[s.heroTitle, type.display, wide && s.heroTitleWide]}>
            {day ? 'Tomorrow’s route' : 'Today’s route'}
          </Text>
          <Text style={[s.heroMuted, type.body]}>{assignment || 'Delivery assignment'}
            {ready && routeInfo.vanTempC != null ? `  ·  Van ${routeInfo.vanTempC}°C` : ''}
          </Text>
          {ready && routeInfo.route && routeInfo.route !== routeInfo.vanId ? <Text style={[s.routeArea, type.body]}>
            {routeInfo.route}
          </Text> : null}
        </View>
        <View style={[s.heroProgress, wide && s.heroProgressWide]}>
          <View style={s.progressHeading}>
            <Text style={[s.heroMuted, type.strong]}>Route progress</Text>
            <Text style={[s.progressValue, type.display]}>{ready ? progress + '%' : '—'}</Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel="Route progress"
            accessibilityValue={{ min: 0, max: 100, now: progress }} style={s.progressTrack}>
            <View style={[s.progressFill, { width: progress + '%' }]} />
          </View>
          <Text style={[s.heroMuted, type.body]}>{ready ? `${delivered + issues} of ${total - paused} stops resolved` : 'Awaiting route data'}</Text>
        </View>
      </View>

      <View style={s.toolbar}>
        <View style={s.segment}>
          {['Today', 'Tomorrow'].map((label, value) => <DriverButton key={label} bare label={label}
            tone={day === value ? 'selected' : 'plain'} selected={day === value}
            disabled={actionLoading || refreshing} onPress={() => changeDay(value)} />)}
        </View>
        <View style={s.toolActions}>
          {canChooseDriver ? <DriverButton label="Switch van" icon="car-outline" disabled={actionLoading || refreshing} onPress={openFleet} /> : null}
          <DriverButton label="All stops" icon="list-outline" disabled={!ready || actionLoading} onPress={openItinerary} />
          {adminView ? <DriverButton label="Refresh route" icon="refresh-outline" iconOnly busy={refreshing} disabled={actionLoading} onPress={refresh} /> : null}
        </View>
      </View>

      {routeError || waiting || rejected.length ? <View style={s.notice}>
        <Ionicons name="cloud-offline-outline" size={20} color={C.warning} />
        <View style={s.grow}>
          <Text accessibilityRole="alert" style={[s.body, type.strong]}>
            {routeError || (waiting ? `${waiting} ${waiting === 1 ? 'update' : 'updates'} saved on this device` : 'Updates need dispatch review')}
          </Text>
          {waiting && routeError ? <Text style={[s.small, type.body]}>{waiting} waiting to sync</Text> : null}
          {rejected.map((entry, index) => (
            <Text key={index} style={[s.small, type.body]}>
              {entry.id} · {entry.status === 'delivered' ? 'Delivery completion'
                : entry.status === 'skipped' ? 'Skipped stop' : 'Cash collection'} · {entry.rejected}
            </Text>
          ))}
          {syncError ? <Text style={[s.small, type.body]}>{syncError}</Text> : null}
          {rejected.length ? <DriverButton bare label="Dismiss reviewed updates" onPress={() => Alert.alert(
            'Dismiss reviewed updates?', 'This clears the reviewed updates from this device.', [
              { text: 'Keep', style: 'cancel' }, { text: 'Dismiss', onPress: clearReviewedUpdates }
            ])} /> : null}
        </View>
        <DriverButton label="Sync now" icon="refresh-outline" iconOnly busy={refreshing} disabled={actionLoading} onPress={refresh} />
      </View> : null}

      <View style={s.metrics}>
        {[
          ['ellipse-outline', 'Pending', pending, C.forest], ['checkmark-circle-outline', 'Delivered', delivered, C.forest],
          ['flag-outline', 'Issues', issues, C.warning], ['pause-circle-outline', 'Paused', paused, C.muted]
        ].map(([icon, label, number, color]) => <View key={label} style={s.metric}>
          <Ionicons name={icon} size={18} color={color} />
          <Text style={[s.metricValue, type.display]}>{ready ? number : '—'}</Text>
          <Text style={[s.small, type.body]}>{label}</Text>
        </View>)}
      </View>

      <View style={[s.columns, wide && s.columnsWide]} onLayout={event => { detailOffset.current = event.nativeEvent.layout.y; }}>
        <View style={[s.grow, s.column]}>
          {ready && total > 0 && pending === 0 ? <View style={s.complete}>
            <Ionicons name="checkmark-circle" size={23} color={C.forest} />
            <View style={s.grow}>
              <Text style={[s.body, type.strong]}>Route complete</Text>
              <Text style={[s.small, type.body]}>{delivered} delivered · {issues} {issues === 1 ? 'issue' : 'issues'} · {paused} paused</Text>
            </View>
          </View> : null}
          {currentStop ? <View style={s.card}>
            <View style={s.sectionBar}>
              <Text style={[s.eyebrow, type.strong]}>STOP {currentIndex + 1} OF {total}</Text>
              <View style={[s.badge, { backgroundColor: status.background }]}>
                <Ionicons name={status.icon} color={status.color} size={15} />
                <Text style={[s.badgeText, type.strong, { color: status.color }]}>{status.label}</Text>
              </View>
            </View>
            <View style={s.detail}>
              <Text accessibilityRole="header" style={[s.stopTitle, type.display]}>{currentStop.customerName}</Text>
              {currentStop.address || currentStop.landmark ? <View style={s.address}>
                <Ionicons name="location-outline" size={19} color={C.forest} />
                <View style={s.grow}>
                  {currentStop.address ? <Text style={[s.body, type.body]}>{currentStop.address}</Text> : null}
                  {currentStop.landmark ? <Text style={[s.small, type.body]}>{currentStop.landmark}</Text> : null}
                </View>
              </View> : null}
              <View style={s.order}>
                <View style={s.grow}>
                  <Text style={[s.eyebrow, type.strong]}>ORDER</Text>
                  <Text style={[s.body, type.strong]}>{currentStop.product}</Text>
                  {currentStop.quantity ? <Text style={[s.small, type.body]}>{currentStop.quantity}</Text> : null}
                </View>
                <View style={s.orderDivider} />
                <View style={s.grow}>
                  <Text style={[s.eyebrow, type.strong]}>DELIVERY WINDOW</Text>
                  <Text style={[s.body, type.strong]}>{currentStop.slot || 'Unspecified'}</Text>
                  {currentStop.bottleType ? <Text style={[s.small, type.body]}>{currentStop.bottleType}</Text> : null}
                </View>
              </View>
              {currentStop.notes || currentStop.silentDrop ? <View style={s.note}>
                <Ionicons name={currentStop.silentDrop ? 'volume-mute-outline' : 'document-text-outline'} size={20} color={C.forest} />
                <View style={s.grow}>
                  <Text style={[s.body, type.strong]}>{currentStop.silentDrop ? 'Silent drop requested' : 'Delivery notes'}</Text>
                  {currentStop.notes ? <Text style={[s.small, type.body]}>{currentStop.notes}</Text> : null}
                </View>
              </View> : null}
              <View style={s.detailActions}>
                <DriverButton label="Directions" icon="navigate-outline" style={s.grow}
                  disabled={!canNavigate} onPress={() => openMaps(currentStop)} />
                <DriverButton label="Call customer" icon="call-outline" style={s.grow}
                  disabled={!dialNumber(currentStop.phone)} onPress={() => callCustomer(currentStop.phone)} />
              </View>
              <View style={[s.payment, needsCash && s.paymentDue]}>
                <Ionicons name={needsCash ? 'cash-outline' : 'shield-checkmark-outline'} size={22} color={needsCash ? C.warning : C.forest} />
                <View style={s.grow}>
                  <Text style={[s.body, type.strong]}>{currentStop.isCOD
                    ? currentStop.codCollected ? 'Cash collected' : isPending(currentStop) ? 'Cash on delivery' : 'Uncollected'
                    : 'Subscription delivery'}</Text>
                  <Text style={[s.small, type.body]}>{currentStop.isCOD
                    ? `${money(currentStop.amountToCollect)}${needsCash ? ' due' : ''}` : 'No cash required'}</Text>
                </View>
                {needsCash && actionable ? <DriverButton label="Record cash" tone="selected" disabled={actionLoading}
                  onPress={() => recordStop({ codCollected: true })} /> : null}
              </View>
              {actionError && !showSkipModal ? <Text accessibilityRole="alert" style={[s.error, type.body]}>{actionError}</Text> : null}
              {currentStop.skipReason ? <Text style={[s.error, type.body]}>{currentStop.skipReason}</Text> : null}
              {currentStop.status === 'delivered' && currentStop.completedAt ? <Text style={[s.small, type.body]}>
                Delivered at {serviceTime(currentStop.completedAt)}
              </Text> : null}
              {actionable ? <>
                <DriverButton label="Mark delivered" icon="checkmark-done-outline" tone="primary"
                  busy={actionLoading} disabled={needsCash} onPress={() => recordStop({ status: 'delivered',
                    ...(currentStop.isCOD && currentStop.codCollected ? { codCollected: true } : {}) })} />
                <DriverButton bare label="Report issue" icon="flag-outline" disabled={actionLoading} onPress={openIssue} />
              </> : null}
            </View>
            <View style={s.stopNav}>
              <DriverButton bare label="Previous" icon="chevron-back" disabled={currentIndex === 0 || actionLoading}
                onPress={() => selectStop(stops[currentIndex - 1], currentIndex - 1, true)} />
              <DriverButton bare label="Next stop" trailing="chevron-forward" disabled={currentIndex === total - 1 || actionLoading}
                onPress={() => selectStop(stops[currentIndex + 1], currentIndex + 1, true)} />
            </View>
          </View> : <View style={[s.card, s.empty]}>
            {loadPending ? <ActivityIndicator color={C.forest} /> : <Ionicons name="trail-sign-outline" size={28} color={C.forest} />}
            <Text accessibilityRole="header" style={[s.panelTitle, type.display]}>
              {loadPending ? 'Loading route' : routeError ? 'Route unavailable' : 'No stops scheduled'}
            </Text>
            {!loadPending ? <Text style={[s.small, type.body]}>{routeError
              ? 'Refresh to check your assignment.' : 'Check the other day or refresh for new assignments.'}</Text> : null}
          </View>}
        </View>

        <View style={[s.column, wide && s.sideColumn]}>
          <View style={s.card}>
            <View style={s.sectionBar}>
              <Text accessibilityRole="header" style={[s.panelTitle, type.display]}>Itinerary</Text>
              {total > 0 ? <DriverButton bare label={`All ${total}`} trailing="chevron-forward" onPress={openItinerary} /> : null}
            </View>
            {total > 0 ? stops.slice(0, 5).map((stop, index) => <DriverStopRow
              key={stopKey(stop)} stop={stop} index={index} active={index === currentIndex}
              disabled={actionLoading} onPress={() => selectStop(stop, index, true)} />)
              : <Text style={[s.panelEmpty, type.body]}>{loadPending ? 'Loading stops…' : 'No stops to show.'}</Text>}
          </View>

          <View style={[s.card, s.utility]}>
            <View style={s.utilityHead}>
              <View style={s.utilityIcon}><Ionicons name="wallet-outline" size={21} color={C.forest} /></View>
              <Text accessibilityRole="header" style={[s.panelTitle, type.display, s.grow]}>Cash summary</Text>
            </View>
            <View style={s.cashStats}>
              <View style={s.grow}><Text style={[s.small, type.body]}>Collected</Text>
                <Text style={[s.cashValue, type.display]}>{ready ? money(cashCollected) : '—'}</Text></View>
              <View style={s.grow}><Text style={[s.small, type.body]}>Pending</Text>
                <Text style={[s.cashValue, type.display]}>{ready ? money(cashDue) : '—'}</Text></View>
            </View>
            <DriverButton label="View cash breakdown" trailing="chevron-forward" disabled={!ready} onPress={() => setShowCash(true)} />
          </View>

          {canTrack || tracking.message ? <View style={[s.card, s.utility]}>
            <View style={s.utilityHead}>
              <View style={s.utilityIcon}><Ionicons name="radio-outline" size={21} color={C.forest} /></View>
              <View style={s.grow}>
                <Text accessibilityRole="header" style={[s.panelTitle, type.display]}>Live location</Text>
                {tracking.session && Platform.OS !== 'web' ? <Text style={[s.small, type.body]}>
                  {tracking.session.background ? 'Background tracking enabled' : 'Foreground only. Keep MilkBee open and the screen unlocked.'}
                </Text> : null}
                <Text style={[s.small, type.body]}>{tracking.session ? 'Sharing · ' + trackingText : trackingText}</Text>
              </View>
            </View>
            {canTrack ? <DriverButton label={tracking.session ? 'Stop sharing' : 'Share location'}
              busy={sharingBusy} onPress={() => tracking.session ? toggleSharing() : setShowTrackingHelp(true)} /> : null}
          </View> : null}
        </View>
      </View>
    </ScrollView>

    <DriverSheet visible={showFleet} title="Switch van" onClose={() => setShowFleet(false)}>
      <ScrollView style={s.sheetScroll}>
        {drivers.map(driver => <DriverButton key={driver.id} label={driver.van} icon="car-outline"
          selected={routeInfo?.driverId === driver.id} tone={routeInfo?.driverId === driver.id ? 'selected' : 'light'}
          disabled={actionLoading || sharingBusy} onPress={async () => {
            setShowFleet(false);
            await syncing.current;
            if (routeInfo?.driverId !== driver.id) router.setParams({ driverId: driver.id, day: String(day) });
          }} style={s.sheetOption} />)}
        {fleetLoading ? <ActivityIndicator accessibilityLabel="Loading fleet" color={C.forest} /> : null}
        {!fleetLoading && !drivers.length && !driverError ? <Text style={[s.panelEmpty, type.body]}>No active vans found.</Text> : null}
        {driverError ? <Text accessibilityRole="alert" style={[s.error, type.body]}>{driverError}</Text> : null}
        {driverError ? <DriverButton label="Retry fleet" onPress={openFleet} /> : null}
      </ScrollView>
    </DriverSheet>

    <DriverSheet visible={showOverviewModal} title="Route itinerary" detail={dateLabel} onClose={() => setShowOverviewModal(false)}>
      <View style={s.filterRow}>
        {['All', 'Pending', 'Delivered', 'Issue', 'Paused'].map(label => <DriverButton bare key={label} label={label}
          selected={stopFilter === label} tone={stopFilter === label ? 'selected' : 'plain'} onPress={() => setStopFilter(label)} />)}
      </View>
      <FlatList style={s.sheetScroll} data={filteredStops} keyExtractor={({ stop }) => stopKey(stop)}
        renderItem={({ item: { stop, index } }) => <DriverStopRow stop={stop} index={index} active={index === currentIndex}
          disabled={actionLoading} onPress={() => selectStop(stop, index, true)} />}
        ListEmptyComponent={<Text style={[s.panelEmpty, type.body]}>No stops match this filter.</Text>} />
    </DriverSheet>

    <DriverSheet visible={showCash} title="Cash breakdown" detail={dateLabel} onClose={() => setShowCash(false)}>
      <View style={s.payment}><Text style={[s.body, type.strong]}>{money(cashCollected)} collected</Text>
        <Text style={[s.body, type.strong]}>{money(cashDue)} pending</Text></View>
      <FlatList style={s.sheetScroll} data={cashStops} keyExtractor={stopKey}
        renderItem={({ item }) => <View style={s.cashLine}>
          <View style={s.grow}><Text style={[s.body, type.strong]}>{item.customerName}</Text>
            <Text style={[s.small, type.body]}>{item.codCollected ? 'Collected' : isPending(item) ? 'Due' : 'Uncollected'}</Text></View>
          <Text style={[s.body, type.strong]}>{money(item.amountToCollect)}</Text>
        </View>}
        ListEmptyComponent={<Text style={[s.panelEmpty, type.body]}>No cash orders on this route.</Text>} />
    </DriverSheet>

    <DriverSheet visible={showSkipModal} title="Report a delivery issue" detail={currentStop?.customerName}
      onClose={() => { if (!actionLoading) setShowSkipModal(false); }}>
      <ScrollView keyboardShouldPersistTaps="handled" style={s.sheetScroll}>
        {issueReasons.map(reason => <DriverButton key={reason} label={reason} selected={skipReason === reason}
          disabled={actionLoading} tone={skipReason === reason ? 'selected' : 'light'}
          icon={skipReason === reason ? 'radio-button-on-outline' : 'radio-button-off-outline'}
          onPress={() => { setSkipReason(reason); setCustomReason(''); }} style={s.sheetOption} />)}
        <FormInput accessibilityLabel="Custom issue reason" placeholder="Or enter a different reason"
          maxLength={300} value={customReason} editable={!actionLoading}
          onChangeText={value => { setCustomReason(value); setSkipReason(''); }} style={[s.input, type.body]} />
        {actionError ? <Text accessibilityRole="alert" style={[s.error, type.body]}>{actionError}</Text> : null}
      </ScrollView>
      <DriverButton label="Record issue and skip stop" icon="flag-outline" tone="danger" busy={actionLoading}
        disabled={!actionable || !(customReason.trim() || skipReason)} onPress={() =>
          recordStop({ status: 'skipped', reason: customReason.trim() || skipReason })} />
    </DriverSheet>

    <DriverSheet visible={showTrackingHelp} title="Share live location" onClose={() => setShowTrackingHelp(false)}>
      <Text style={[s.body, type.body]}>MilkBee collects your precise location, speed, direction, accuracy and time to show your van on the route map to dispatch and customers waiting for your delivery.</Text>
      <Text style={[s.small, type.body]}>{Platform.OS === 'web' ? 'Keep this tab open while sharing.' :
        'MilkBee collects location even when the app is closed or not in use. Background access keeps the map current when you use navigation or lock the screen.'}</Text>
      <Text style={[s.small, type.body]}>{Platform.OS === 'android' ? 'Choose Precise, then Allow all the time for background updates. Allow notifications to see when sharing is active. ' : ''}Tap Stop sharing on your route to end sharing. Sessions last up to 8 hours. You can deliver without sharing.</Text>
      <DriverButton label="Start sharing" icon="radio-outline" tone="primary" disabled={!canTrack || sharingBusy} onPress={() => {
        setShowTrackingHelp(false);
        void toggleSharing();
      }} />
    </DriverSheet>
  </View>;
}
