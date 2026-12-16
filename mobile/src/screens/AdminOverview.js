import React, { useCallback, useState } from 'react';
import { AppState, Image, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AdminBadge, AdminButton, AdminEmpty, AdminHeading, AdminLinkTarget, AdminLoading, AdminNotice, AdminPage, useAdminLayout } from '../components/AdminUI';
import { deliveryLabel, money } from '../components/Storefront';
import { AdminColors as C } from '../theme/adminDesign';
import { useHomeType } from '../theme/homeDesign';
import { deliveryDate } from '../utils/dates';

const count = new Intl.NumberFormat('en-IN');
const overviewDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long'
});

const statusInfo = {
  delivered: ['Delivered', 'success', '#4B7859'],
  pending: ['Pending', 'warning', '#D4A75D'],
  issue: ['Issues', 'danger', '#BD6D5A'],
  paused: ['Paused', 'info', '#869BA1']
};

function manifestLink(day, filters = {}) {
  return { pathname: '/admin', params: { section: 'manifest', day: String(day), ...filters } };
}

function useOverview(date, revision) {
  const [result, setResult] = useState(null);
  useFocusEffect(useCallback(() => {
    let timer;
    let pending;
    let stopped = false;
    async function load() {
      if (pending || stopped) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const [metrics, manifest] = await Promise.allSettled([
          api.getAdminMetrics(date, controller.signal), api.getAdminManifest(date, controller.signal)
        ]);
        if (controller.signal.aborted) return;
        setResult(current => {
          const previous = current?.date === date ? current : {};
          return {
            date,
            revision,
            metrics: metrics.value?.metrics ?? previous.metrics,
            manifest: manifest.value?.manifest ?? previous.manifest,
            error: metrics.status === 'rejected' || manifest.status === 'rejected'
          };
        });
      } finally {
        pending = null;
        if (!stopped) timer = setTimeout(poll, 30_000);
      }
    }
    function poll() {
      if (['background', 'inactive'].includes(AppState.currentState)) timer = setTimeout(poll, 30_000);
      else void load();
    }
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
      pending?.abort();
    };
  }, [date, revision]));
  return result?.date === date ? result : null;
}

function Metric({ label, value, detail, icon, ink, tint, href, style }) {
  const type = useHomeType();
  return <Link href={href} asChild>
    <AdminLinkTarget accessibilityRole="link" interactionStyle={({ pressed, hovered, focused }) => [
      styles.metric, style, (pressed || hovered || focused) && styles.interactive, focused && styles.focused
    ]}>
      <View style={styles.metricTop}>
        <View style={[styles.metricIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={21} color={ink} /></View>
        <Ionicons name="arrow-up-outline" size={15} color={C.muted} style={styles.diagonal} />
      </View>
      <Text style={[styles.metricLabel, type.strong]}>{label}</Text>
      <Text style={[styles.metricValue, type.display]}>{value}</Text>
      <Text style={[styles.small, type.body]}>{detail}</Text>
    </AdminLinkTarget>
  </Link>;
}

function ProgressPanel({ day, counts, loadable }) {
  const type = useHomeType();
  const groups = Object.entries(statusInfo);
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const deliveryTotal = total - counts.paused;
  const percent = deliveryTotal ? Math.round(counts.delivered / deliveryTotal * 100) : 0;
  return <View style={[styles.panel, styles.progressPanel]}>
    <AdminHeading title="Delivery progress" detail={day === 0 ? 'Today’s manifest' : 'Tomorrow’s manifest'} />
    <View style={styles.progressSummary}>
      <Text style={[styles.progressValue, type.display]}>{loadable ? percent + '%' : '—'}</Text>
      <Text style={[styles.small, type.body]}>{loadable ? `${counts.delivered} of ${deliveryTotal} stops delivered` : 'Waiting for manifest data'}</Text>
    </View>
    <View accessibilityLabel={loadable ? `${percent}% delivered` : 'Delivery progress unavailable'} style={styles.progressBar}>
      {groups.filter(([key]) => counts[key] > 0).map(([key, [,, color]]) =>
        <View key={key} style={{ flex: counts[key], backgroundColor: color }} />)}
    </View>
    <View style={styles.legend}>
      {groups.map(([key, [label,, color]]) => <Link key={key} href={manifestLink(day, { status: key })} asChild>
        <AdminLinkTarget accessibilityRole="link" interactionStyle={({ pressed, hovered, focused }) => [
          styles.legendItem, (pressed || hovered || focused) && styles.interactive, focused && styles.focused
        ]}>
          <View style={[styles.legendDot, { backgroundColor: color }]} />
          <Text style={[styles.small, type.body]}>{label}</Text>
          <Text style={[styles.legendValue, type.strong]}>{loadable ? count.format(counts[key]) : '—'}</Text>
        </AdminLinkTarget>
      </Link>)}
    </View>
  </View>;
}

function DispatchQueue({ day, unassigned, issues }) {
  const type = useHomeType();
  const items = [
    ['swap-horizontal-outline', 'Unassigned stops', unassigned, 'unassigned', C.honey, C.ochre],
    ['alert-circle-outline', 'Delivery issues', issues, 'issue', C.rose, C.red]
  ];
  return <View style={[styles.panel, styles.queuePanel]}>
    <AdminHeading title="Dispatch queue" detail="Stops that need a follow-up" />
    <View style={styles.queue}>
      {items.map(([icon, label, value, status, tint, ink]) => <Link key={status} href={manifestLink(day, { status })} asChild>
        <AdminLinkTarget accessibilityRole="link" interactionStyle={({ pressed, hovered, focused }) => [
          styles.queueRow, (pressed || hovered || focused) && styles.interactive, focused && styles.focused
        ]}>
          <View style={[styles.queueIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={18} color={ink} /></View>
          <Text style={[styles.queueLabel, type.strong]}>{label}</Text>
          <Text style={[styles.queueCount, type.display]}>{value == null ? '—' : count.format(value)}</Text>
          <Ionicons name="chevron-forward" size={14} color={C.muted} />
        </AdminLinkTarget>
      </Link>)}
    </View>
    <AdminButton href="/admin?section=fleet" label="Open live fleet" icon="radio-outline" endIcon="arrow-forward" tone="light" />
  </View>;
}

function StopList({ day, stops, compact }) {
  const type = useHomeType();
  const columns = ['Recipient', 'Delivery', 'Van', 'Status'];
  return <View style={[styles.panel, styles.table]}>
    <View style={styles.tableHeading}>
      <AdminHeading title="Manifest preview" detail={deliveryLabel(deliveryDate(day))} />
      <AdminButton label="View manifest" href={manifestLink(day)} tone="light" endIcon="arrow-forward" />
    </View>
    {stops.length ? <>
      {!compact && <View style={[styles.stopRow, styles.columnHeaders]}>{columns.map((column, index) =>
        <Text key={column} style={[styles.column, index === 0 && styles.recipientColumn, styles.columnLabel, type.strong]}>{column}</Text>)}
        <View style={styles.tableArrow} />
      </View>}
      {stops.slice(0, 5).map(item => {
        const [status, tone] = item.statusCode === 'pending' && !item.driverId
          ? ['Unassigned', 'warning'] : statusInfo[item.statusCode] || [item.status, 'quiet'];
        const initials = item.recipient?.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase() || '—';
        return <Link key={item.id} href={manifestLink(day, { stop: item.id })} asChild>
          <AdminLinkTarget accessibilityRole="link" accessibilityLabel={`View stop for ${item.recipient}`}
            interactionStyle={({ pressed, hovered, focused }) => [styles.stopRow, (pressed || hovered || focused) && styles.interactive, focused && styles.focused]}>
            <View style={[styles.column, styles.recipientColumn, styles.recipient]}>
              <View style={styles.stopAvatar}><Text style={[styles.stopInitial, type.strong]}>{initials}</Text></View>
              <View style={styles.stopDetails}>
                <Text numberOfLines={1} style={[styles.queueLabel, type.strong]}>{item.recipient}</Text>
                <Text numberOfLines={1} style={[styles.small, type.body]}>{compact ? item.product : item.address}</Text>
              </View>
            </View>
            {!compact && <>
              <Text numberOfLines={1} style={[styles.column, styles.small, type.body]}>{item.product}</Text>
              <Text numberOfLines={1} style={[styles.column, styles.small, type.body]}>{item.driverId ? item.van : 'Unassigned'}</Text>
            </>}
            <View style={!compact && styles.column}><AdminBadge label={status} tone={tone} /></View>
            <Ionicons name="chevron-forward" size={16} color={C.muted} style={styles.tableArrow} />
          </AdminLinkTarget>
        </Link>;
      })}
    </> : <Text style={[styles.tableEmpty, type.body]}>No deliveries are scheduled for this date.</Text>}
  </View>;
}

export default function AdminOverview() {
  const type = useHomeType();
  const { authStatus } = useAuth();
  const { contentWidth } = useAdminLayout();
  const { overviewDay } = useLocalSearchParams();
  const day = overviewDay === '1' ? 1 : overviewDay === '0' || authStatus?.mode !== 'demo' ? 0 : 1;
  const date = deliveryDate(day);
  const [revision, setRevision] = useState(0);
  const result = useOverview(date, revision);
  const { metrics, manifest: stops, error } = result || {};
  const counts = { delivered: 0, pending: 0, issue: 0, paused: 0 };
  let unassigned = 0;
  for (const stop of stops || []) {
    counts[stop.statusCode]++;
    if (stop.statusCode === 'pending' && !stop.driverId) unassigned++;
  }
  const compact = contentWidth < 650;
  const wide = contentWidth >= 850;
  const metricsData = [
    ['Scheduled stops', stops ? count.format(stops.length) : '—', stops ? `${count.format(counts.pending)} awaiting delivery` : 'Delivery manifest', 'clipboard-outline', C.forest, C.sage, manifestLink(day)],
    ['Milk volume', metrics ? `${count.format(metrics.tomorrowVolumeLitres)} L` : '—', metrics ? `${count.format(metrics.tomorrowScheduledBottles)} bottles scheduled` : 'Scheduled milk', 'water-outline', C.slate, C.blue, manifestLink(day)],
    ['Active vans', metrics ? count.format(metrics.activeDriversCount) : '—', 'Fleet and route tracking', 'car-outline', C.ochre, C.honey, '/admin?section=fleet'],
    ['Cash to collect', metrics ? money(metrics.pendingCODAmount) : '—', metrics ? `${money(metrics.collectedCODAmount)} already collected` : 'Cash on delivery', 'wallet-outline', C.forest, C.sage, manifestLink(day)]
  ];
  return <AdminPage>
    <View style={[styles.hero, compact && styles.heroCompact]}>
      <View style={[styles.heroCopy, !compact && styles.heroCopyWide]}>
        <View style={styles.heroDate}>
          <Ionicons name="calendar-outline" size={16} color={C.gold} />
          <Text style={[styles.heroDateText, type.strong]}>{overviewDate.format(new Date(date + 'T12:00:00+05:30'))}</Text>
        </View>
        <Text accessibilityRole="header" style={[styles.heroTitle, type.display, compact && styles.heroTitleCompact]}>Dispatch overview</Text>
        <Text style={[styles.heroDetail, type.body]}>Manage deliveries, van assignments, and collections.</Text>
        <View style={styles.heroActions}>
          <AdminButton label="Open manifest" tone="gold" href={manifestLink(day)} endIcon="arrow-forward" />
        </View>
      </View>
      {!compact && <Image source={require('../../assets/milkbee-hero.jpg')} style={styles.heroPhoto} resizeMode="cover" accessible={false} />}
    </View>

    <View style={styles.overviewHeading}>
      <AdminHeading title={day === 0 ? 'Today at a glance' : 'Tomorrow at a glance'} detail={deliveryLabel(date)} />
      <View style={styles.dateActions}>
        <View style={styles.dateGroup}>
          {[['Today', 0], ['Tomorrow', 1]].map(([label, value]) => <AdminButton key={value} label={label}
            onPress={() => router.setParams({ overviewDay: String(value) })} selected={day === value} tone={day === value ? 'primary' : 'ghost'} />)}
        </View>
        <AdminButton label="Refresh overview" icon="refresh-outline" iconOnly tone="light" disabled={result?.revision !== revision} onPress={() => setRevision(value => value + 1)} />
      </View>
    </View>

    {error && <AdminNotice message={metrics || stops ? 'Some dispatch data could not be refreshed. Recent values may still be visible.'
      : 'Dispatch data could not be loaded.'} onRetry={() => setRevision(value => value + 1)} />}
    {!result && <AdminLoading label="Loading dispatch overview" />}
    <View style={styles.metrics}>{metricsData.map(([label, value, detail, icon, ink, tint, href]) =>
      <Metric key={label} label={label} value={value} detail={detail} icon={icon} ink={ink} tint={tint} href={href}
        style={wide ? styles.metricWide : styles.metricCompact} />)}
    </View>
    <View style={[styles.panels, wide && styles.widePanels]}>
      <ProgressPanel day={day} counts={counts} loadable={Boolean(stops)} />
      <DispatchQueue day={day} unassigned={stops ? unassigned : null} issues={stops ? counts.issue : null} />
    </View>
    {stops ? <StopList day={day} stops={stops} compact={compact} /> : error ?
      <AdminEmpty icon="clipboard-outline" title="Manifest unavailable" detail="Open the manifest to retry loading delivery stops.">
        <AdminButton label="Open manifest" href={manifestLink(day)} tone="light" endIcon="arrow-forward" />
      </AdminEmpty> : null}
  </AdminPage>;
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, overflow: 'hidden', backgroundColor: C.deep, minHeight: 222, flexDirection: 'row' },
  heroCompact: { minHeight: 0 },
  heroCopy: { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 25, paddingVertical: 25, gap: 7 },
  heroCopyWide: { marginRight: '39%', paddingLeft: 30 },
  heroDate: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroDateText: { color: '#FBD88D', fontSize: 13, lineHeight: 19 },
  heroTitle: { fontSize: 48, lineHeight: 54, letterSpacing: -2.4, color: C.white },
  heroTitleCompact: { fontSize: 35, lineHeight: 40, letterSpacing: -1.4 },
  heroDetail: { color: '#CDDCCF', fontSize: 14, lineHeight: 21 },
  heroActions: { marginTop: 9, alignItems: 'flex-start' },
  heroPhoto: { position: 'absolute', right: 0, top: 0, width: '39%', height: '100%', backgroundColor: C.gold },
  overviewHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  dateActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateGroup: { flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 3, backgroundColor: C.surface },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metric: { minWidth: 0, padding: 15, minHeight: 145, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface },
  metricWide: { flex: 1 },
  metricCompact: { flexBasis: '45%', flexGrow: 1 },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  metricIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  diagonal: { transform: [{ rotate: '45deg' }] },
  metricLabel: { color: C.muted, fontSize: 12, lineHeight: 17 },
  metricValue: { color: C.ink, fontSize: 31, lineHeight: 38, letterSpacing: -1.15 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  panels: { gap: 14 },
  widePanels: { flexDirection: 'row', alignItems: 'stretch' },
  panel: { borderWidth: 1, borderColor: C.line, borderRadius: 16, backgroundColor: C.surface, minWidth: 0, padding: 18, gap: 12 },
  progressPanel: { flex: 1.55 },
  queuePanel: { flex: 1, alignItems: 'stretch' },
  progressSummary: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignItems: 'baseline' },
  progressValue: { color: C.ink, fontSize: 41, letterSpacing: -1.8, lineHeight: 45 },
  progressBar: { flexDirection: 'row', height: 12, backgroundColor: C.inset, overflow: 'hidden', borderRadius: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: -5 },
  legendItem: { flexDirection: 'row', alignItems: 'center', minHeight: 38, paddingHorizontal: 5, borderRadius: 6, gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendValue: { color: C.ink, fontSize: 13 },
  queue: { marginHorizontal: -5, gap: 4 },
  queueRow: { minHeight: 49, borderRadius: 10, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, gap: 8 },
  queueIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  queueLabel: { color: C.ink, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  queueCount: { color: C.ink, textAlign: 'right', flex: 1, fontSize: 21, lineHeight: 25 },
  table: { padding: 0, gap: 0, overflow: 'hidden' },
  tableHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: 17 },
  stopRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line },
  columnHeaders: { minHeight: 38, backgroundColor: C.inset },
  column: { flex: 1, minWidth: 0 },
  recipientColumn: { flex: 1.5 },
  columnLabel: { color: C.muted, fontSize: 12, lineHeight: 16 },
  recipient: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stopAvatar: { width: 33, height: 33, borderRadius: 10, backgroundColor: C.sage, justifyContent: 'center', alignItems: 'center' },
  stopInitial: { color: C.forest, fontSize: 11 },
  stopDetails: { flex: 1, minWidth: 0 },
  tableArrow: { width: 16 },
  tableEmpty: { padding: 17, color: C.muted, fontSize: 14, lineHeight: 21 },
  interactive: { backgroundColor: C.inset },
  focused: { borderColor: C.ochre }
});
