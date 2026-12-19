import React, { useCallback, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../api/client';
import { Colors } from '../theme/colors';
import { AdminColors as A } from '../theme/adminDesign';
import { HomeColors as C, useHomeType } from '../theme/homeDesign';
import { deliveryDate } from '../utils/dates';
import { OrderButton } from './OrderCards';
import { deliveryLabel } from './Storefront';
import { AdminButton, AdminHeading } from './AdminUI';
import TrackingMap from './TrackingMap';

const statusInfo = {
  live: ['Live', 'Receiving location from the courier.', 'radio-outline', Colors.pastureDark, Colors.pastureSoft],
  waiting: ['Awaiting courier', 'The courier can share their location when the route gets underway.', 'time-outline', Colors.amberDark, Colors.amberSoft],
  acquiring: ['Getting GPS fix', 'The courier has started sharing. Waiting for a reliable location.', 'locate-outline', Colors.chillerBlue, Colors.chillerSoft],
  delayed: ['Signal delayed', 'New location updates are temporarily unavailable.', 'cloud-offline-outline', Colors.terracottaDark, Colors.terracottaSoft],
  complete: ['Route closed', 'There are no pending stops on this route.', 'checkmark-circle-outline', Colors.pastureDark, Colors.pastureSoft],
  idle: ['No stops', 'There are no scheduled stops for this van today.', 'car-outline', Colors.textMuted, Colors.surfaceSubtle],
};

const customerStatusColors = {
  live: [C.onForest, C.forest],
  waiting: [C.onGold, C.gold],
  acquiring: [C.onGold, C.gold],
  delayed: [C.error, C.errorTint],
  complete: [C.forest, C.sage],
  idle: [C.ink, C.line]
};

function stopSummary(counts = {}) {
  return [[counts.pending, 'pending'], [counts.delivered, 'delivered'], [counts.issues, 'with issues'], [counts.paused, 'paused']]
    .filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(' · ');
}

function TrackingRoute({ route, now, offline, dispatch }) {
  const { position, counts, van } = route;
  const age = position ? Math.max(0, now - position.recordedAt) : Infinity;
  const status = route.status === 'live' && (offline || age >= 30_000) ? 'delayed' : route.status;
  const [label, detail, icon, dispatchInk, dispatchSurface] = statusInfo[status] || statusInfo.waiting;
  const [ink, surface] = dispatch ? [dispatchInk, dispatchSurface] : customerStatusColors[status] || customerStatusColors.waiting;
  const detailStyle = dispatch ? styles.detail : styles.customerDetail;
  const visible = position && age < 300_000;
  const summary = stopSummary(counts);

  return <View style={[styles.route, !dispatch && styles.customerRoute]}>
    <View style={styles.routeHeader}>
      <View style={styles.routeName}>
        <Text style={[styles.van, !dispatch && styles.customerVan]}>{van}</Text>
        {dispatch && route.driverName ? <Text style={styles.detail}>{route.driverName}</Text> : null}
      </View>
      <View style={[styles.badge, { backgroundColor: surface }]}>
        <Ionicons name={icon} size={15} color={ink} />
        <Text style={[styles.badgeText, { color: ink }]}>{label}</Text>
      </View>
    </View>
    {summary ? <Text style={[styles.stopSummary, !dispatch && styles.customerVan]}>{summary}</Text> : null}
    {visible ? <>
      <TrackingMap position={position} trail={route.trail} live={status === 'live'} />
      <View style={styles.telemetry}>
        <Text style={detailStyle}>Updated {new Date(position.recordedAt).toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit'
        })}</Text>
        <Text style={detailStyle}>Accuracy ±{Math.ceil(position.accuracy)} m</Text>
        {dispatch && status === 'live' && position.speed != null
          ? <Text style={styles.detail}>{Math.round(position.speed * 3.6)} km/h</Text> : null}
      </View>
    </> : <View style={styles.signal}><Ionicons name={icon} size={18} color={dispatch ? ink : C.forest} /><Text style={detailStyle}>{detail}</Text></View>}
    {dispatch ? <AdminButton label="Open courier route" tone="light" endIcon="arrow-forward"
      href={{ pathname: '/courier', params: { driverId: route.driverId, day: '0' } }} /> : null}
  </View>;
}

export default function DeliveryTracking({ dispatch = false, onDeliveryChanged }) {
  const type = useHomeType();
  const [tracking, setTracking] = useState(null);
  const [clock, setClock] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const previous = useRef(null);
  const refresh = useRef(null);
  const fetchTracking = dispatch ? api.getDispatchTracking : api.getDeliveryTracking;

  useFocusEffect(useCallback(() => {
    let stopped = false;
    let timer;
    let pending;
    const poll = async () => {
      if (stopped || pending || ['background', 'inactive'].includes(AppState.currentState)) return;
      clearTimeout(timer);
      setClock({ now: Date.now(), date: deliveryDate() });
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 8000);
      let delay = 10_000;
      try {
        const result = await fetchTracking(controller.signal);
        if (stopped) return;
        const state = JSON.stringify(result.counts);
        if (previous.current !== null && previous.current !== state) onDeliveryChanged?.();
        previous.current = state;
        setTracking({ ...result, receivedAt: Date.now() });
        setError('');
        if (result.routes.some(route => ['live', 'delayed', 'acquiring'].includes(route.status))) delay = 3000;
        else if (!result.counts?.pending) delay = 20_000;
      } catch (failure) {
        if (stopped) return;
        if (failure.status === 401 || failure.status === 403) setTracking(null);
        setError('Could not refresh tracking. Reconnecting…');
      } finally {
        clearTimeout(timeout);
        pending = null;
        if (!stopped) {
          setClock({ now: Date.now(), date: deliveryDate() });
          timer = setTimeout(poll, delay);
        }
      }
    };
    refresh.current = poll;
    void poll();
    const listener = AppState.addEventListener('change', next => {
      if (next === 'active') void poll();
      else clearTimeout(timer);
    });
    return () => {
      stopped = true;
      refresh.current = null;
      clearTimeout(timer);
      pending?.abort();
      listener.remove();
    };
  }, [fetchTracking, onDeliveryChanged]));

  const result = tracking?.date === clock?.date ? tracking : null;
  const routes = result?.routes || [];
  const route = routes.find(item => item.driverId === selected)
    || routes.find(item => item.status === 'live')
    || routes.find(item => item.counts?.pending > 0)
    || routes.find(item => item.status === 'complete')
    || routes[0];
  const now = result ? (result.serverTime || result.receivedAt) + Math.max(0, clock.now - result.receivedAt) : clock?.now || 0;
  const summary = stopSummary(result?.counts);
  const liveCount = routes.filter(item => item.status === 'live' && item.position && now - item.position.recordedAt < 30_000 && !error).length;
  const empty = result?.counts?.pending ? 'Your delivery is waiting for a courier assignment.'
    : summary ? summary : 'There are no deliveries scheduled for today.';

  return <View style={[styles.panel, !dispatch && styles.customerPanel]}>
    {dispatch ? <AdminHeading title="Fleet activity"
      detail={result ? `${deliveryLabel(result.date)} · ${liveCount} live · ${routes.length} vans` : undefined} />
      : <View style={styles.customerHeading}>
        <Text accessibilityRole="header" style={[styles.customerTitle, type.display]}>Track today’s delivery</Text>
        {result ? <Text style={[styles.customerDetail, type.body]}>{deliveryLabel(result.date)}</Text> : null}
      </View>}
    {dispatch && summary ? <Text style={styles.stopSummary}>{summary}</Text> : null}
    {error ? <View style={styles.notice}>
      <Text accessibilityRole="alert" style={[styles.noticeText, !dispatch && styles.customerError]}>{error}</Text>
      {dispatch ? <AdminButton label="Retry tracking" tone="light" icon="refresh-outline" onPress={() => refresh.current?.()} />
        : <OrderButton label="Retry tracking" icon="refresh-outline" onPress={() => refresh.current?.()} />}
    </View> : null}
    {result?.unassigned > 0 && dispatch ? <View style={styles.notice}>
      <Text style={styles.noticeText}>{result.unassigned} pending {result.unassigned === 1 ? 'stop needs' : 'stops need'} a van.</Text>
      <AdminButton label="View unassigned stops" href="/admin?section=manifest&day=0&status=unassigned" tone="light" endIcon="arrow-forward" />
    </View> : null}
    {dispatch && routes.length > 1 ? <View style={styles.selectors}>{routes.map(item => (
      <AdminButton key={item.driverId} label={item.van} selected={item.driverId === route?.driverId}
        tone={item.driverId === route?.driverId ? 'primary' : 'light'}
        icon={item.status === 'live' && !error ? 'radio-outline' : 'car-outline'} onPress={() => setSelected(item.driverId)} />
    ))}</View> : null}
    {dispatch && route ? <TrackingRoute key={route.driverId} route={route} now={now} offline={Boolean(error)} dispatch /> : null}
    {!dispatch ? routes.map(item => <TrackingRoute key={item.driverId} route={item} now={now} offline={Boolean(error)} />) : null}
    {!routes.length && !error ? <Text style={[styles.detail, !dispatch && [styles.customerDetail, type.body]]}>
      {result ? dispatch ? 'There are no active vans configured.' : empty : 'Checking delivery status…'}
    </Text> : null}
    {!dispatch && routes.length > 0 && result?.unassigned > 0
      ? <Text style={[styles.customerDetail, type.body]}>An additional delivery is waiting for a courier assignment.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { padding: 16, marginBottom: 16, gap: 12, borderRadius: 17, borderWidth: 1, borderColor: A.line, backgroundColor: A.surface },
  customerPanel: { backgroundColor: C.card, borderColor: C.line, marginBottom: 12, gap: 9 },
  customerHeading: { gap: 3 },
  customerTitle: { color: C.ink, fontSize: 21, letterSpacing: -0.4 },
  customerDetail: { color: C.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  route: { padding: 12, gap: 10, borderRadius: 13, borderWidth: 1, borderColor: A.line, backgroundColor: A.inset },
  customerRoute: { backgroundColor: C.paper, borderColor: C.line },
  routeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  routeName: { gap: 3 },
  van: { fontSize: 17, fontWeight: '800', color: Colors.primary },
  customerVan: { color: C.ink },
  badge: { borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 9 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  detail: { fontSize: 13, color: Colors.textMuted, flexShrink: 1 },
  stopSummary: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
  signal: { paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  telemetry: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  selectors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notice: { gap: 8, alignItems: 'flex-start' },
  noticeText: { color: Colors.terracottaDark, fontSize: 13 },
  customerError: { color: C.error },
});
