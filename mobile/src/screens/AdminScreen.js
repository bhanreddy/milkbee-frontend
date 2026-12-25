// mobile/src/screens/AdminScreen.js
import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal
} from 'react-native';
import { callCustomer, dialNumber, destination, openMaps } from '../utils/deliveryLinks';
import { Alert } from '../utils/alerts';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { photoSource, deliveryLabel, money } from '../components/Storefront';
import { AdminBadge, AdminButton as StoreButton, AdminEmpty, AdminLoading, AdminNotice, AdminPage, useAdminLayout } from '../components/AdminUI';
import { AdminColors as C } from '../theme/adminDesign';
import { Feedback, Pager } from '../components/ManagementControls';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../theme/colors';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import DeliveryTracking from '../components/DeliveryTracking';
import { printBlueprint } from '../utils/printBlueprint';

import { deliveryDate } from '../utils/dates';


const pageInfo = {
  fleet: ['Live fleet', 'See van activity, route progress, and live courier location.'],
  manifest: ['Delivery manifest', 'Review scheduled stops, check collections, and assign vans.'],
  zones: ['Delivery zones', 'Review coverage, van assignments, and the print-ready dispatch map.'],
  storefront: ['Showcase cards', 'Manage the product cards featured on the customer home screen.']
};

const manifestPageSize = 20;
function collectionState(item) {
  if (!item.isCOD) return null;
  if (item.codCollected || item.statusCode === 'delivered') return 'paid';
  return item.statusCode === 'pending' ? 'due' : 'uncollected';
}

const collectionLabels = { due: 'Cash due', paid: 'Cash collected' };

const statusInfo = {
  all: ['All', 'quiet'], unassigned: ['Unassigned', 'warning'], pending: ['Pending', 'warning'],
  delivered: ['Delivered', 'success'], issue: ['Issues', 'danger'], paused: ['Paused', 'info']
};

// Geographic bounding box for Jadcherla and historical routes
const GEO_BOUNDS = {
  minLat: 16.70,
  maxLat: 17.510,
  minLng: 78.08,
  maxLng: 78.450
};

const CARD_PRESETS = [
  {
    key: 'honey',
    label: '🍯 Forest Honey',
    tag: '100% PURE & RAW',
    tagIcon: 'sparkles',
    title: 'Wild forest\nhoney',
    detail: 'Unfiltered golden apiary nectar',
    badgeBg: 'rgba(255, 183, 3, 0.22)',
    badgeColor: '#FFD166',
    bg: '#281508',
    accent: '#FFB703',
    photoBg: '#543212',
    image: '/assets/market-honey.jpg',
    productId: 'honey',
    productType: 'pantry',
    productName: 'Raw Forest Wildflower Honey',
    price: '320',
    unit: '300 g Glass Jar',
    description: 'Ethically harvested from pristine Eastern Ghats wildflower apiaries. Unfiltered, unheated, and loaded with natural beneficial enzymes and wild pollen notes.'
  },
  {
    key: 'ghee',
    label: '🧈 A2 Bilona Ghee',
    tag: 'BILONA CHURNED',
    tagIcon: 'flame',
    title: 'Golden A2\ncurd ghee',
    detail: 'Simmered slow in clay vats',
    badgeBg: 'rgba(251, 133, 0, 0.22)',
    badgeColor: '#FFBA08',
    bg: '#261604',
    accent: '#FB8500',
    photoBg: '#593D0E',
    image: '/assets/market-ghee.jpg',
    productId: 'ghee',
    productType: 'pantry',
    productName: 'Vedic Bilona A2 Desi Cow Ghee',
    price: '750',
    unit: '500 ml Glass Jar',
    description: 'Crafted following ancient Vedic bilona traditions: cultured whole A2 cow curd is churned with wooden bilona, and simmered slowly in clay handis on low heat into granular golden nectar.'
  },
  {
    key: 'paneer',
    label: '🧀 Malai Paneer',
    tag: 'HANDCRAFTED DAILY',
    tagIcon: 'leaf',
    title: 'Fresh farm\nmalai paneer',
    detail: 'Melt-in-mouth morning batch',
    badgeBg: 'rgba(82, 183, 136, 0.22)',
    badgeColor: '#A7E8BD',
    bg: '#0E261B',
    accent: '#52B788',
    photoBg: '#19422F',
    image: '/assets/market-paneer.jpg',
    productId: 'paneer',
    productType: 'pantry',
    productName: 'Farm-Fresh Malai Paneer',
    price: '140',
    unit: '200 g Vacuum Pack',
    description: 'Artisanal malai paneer crafted fresh each morning from whole cow milk. Zero starch, zero chemical coagulants, zero preservatives. Ultra-soft, velvety texture.'
  },
  {
    key: 'curd',
    label: '🥣 Set Curd',
    tag: 'PROBIOTIC RICH',
    tagIcon: 'heart',
    title: 'Artisanal set\ncurd handi',
    detail: 'Naturally set in clay pot',
    badgeBg: 'rgba(100, 223, 223, 0.22)',
    badgeColor: '#72EFDD',
    bg: '#1B2A38',
    accent: '#64DFDF',
    photoBg: '#23384A',
    image: '/assets/market-curd.jpg',
    productId: 'curd',
    productType: 'pantry',
    productName: 'Artisanal Set Curd in Clay Handi',
    price: '85',
    unit: '400 g Earthen Pot',
    description: 'Naturally set in traditional clay handis with pure indigenous probiotic culture. Incredibly creamy, thick and mildly tangy.'
  },
  {
    key: 'a2-cow',
    label: '🥛 A2 Cow Milk',
    tag: 'FARM FRESH',
    tagIcon: 'water',
    title: 'Milk for\ntomorrow',
    detail: 'Cash on one-time orders',
    badgeBg: 'rgba(72, 202, 228, 0.18)',
    badgeColor: '#90E0EF',
    bg: '#0F2238',
    accent: '#48CAE4',
    photoBg: '#7A6448',
    image: '/assets/morning-milk.jpg',
    productId: 'a2-cow',
    productType: 'milk',
    productName: 'A2 Gir Cow Farm Milk',
    price: '95',
    unit: '1 Litre Glass Bottle',
    description: 'Single-origin Vedic A2 Gir Cow Milk, bottled fresh within two hours of dawn milking. Pasture-grazed on Telangana estate with natural golden creamline. Boil before drinking.'
  },
  {
    key: 'buffalo',
    label: '🐃 Buffalo Milk',
    tag: 'RICH & CREAMY',
    tagIcon: 'star',
    title: 'Creamy buffalo\nfarm milk',
    detail: '7.5% natural butterfat malai',
    badgeBg: 'rgba(226, 232, 240, 0.22)',
    badgeColor: '#F8FAFC',
    bg: '#1C1F24',
    accent: '#CBD5E1',
    photoBg: '#2A2E35',
    image: '/assets/morning-milk.jpg',
    productId: 'buffalo',
    productType: 'milk',
    productName: 'Creamy Buffalo Farm Milk',
    price: '90',
    unit: '1 Litre Glass Bottle',
    description: 'Heavy, naturally sweet Murrah buffalo milk with dense golden malai layer. Perfect for filter coffee and traditional curd.'
  }
];

const THEME_OPTIONS = [
  { id: 'navy', label: 'Navy', bg: '#0F2238', accent: '#48CAE4', badgeBg: 'rgba(72, 202, 228, 0.18)', badgeColor: '#90E0EF' },
  { id: 'amber', label: 'Amber', bg: '#281508', accent: '#FFB703', badgeBg: 'rgba(255, 183, 3, 0.22)', badgeColor: '#FFD166' },
  { id: 'gold', label: 'Gold', bg: '#261604', accent: '#FB8500', badgeBg: 'rgba(251, 133, 0, 0.22)', badgeColor: '#FFBA08' },
  { id: 'emerald', label: 'Emerald', bg: '#0E261B', accent: '#52B788', badgeBg: 'rgba(82, 183, 136, 0.22)', badgeColor: '#A7E8BD' },
  { id: 'slate', label: 'Slate', bg: '#1B2A38', accent: '#64DFDF', badgeBg: 'rgba(100, 223, 223, 0.22)', badgeColor: '#72EFDD' }
];

function DeliveryPincodes({ zones, onChange }) {
  const [zoneId, setZoneId] = useState('zone-jadcherla');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const zone = zones.find(item => item.id === zoneId) || zones[0];

  async function save(value, remove = false) {
    setSaving(true);
    setError('');
    try {
      const result = await api.updatePincode(zone.id, value, remove);
      onChange(result.zones);
      if (!remove) setPin('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(value) {
    Alert.alert(`Delete PIN code ${value}?`,
      `New orders and subscriptions for ${value} in ${zone.name} will stop. Existing bookings will stay scheduled.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => save(value, true) }
      ]);
  }

  return <View style={[styles.mapSectionCard, { gap: 12 }]}>
    <Text style={styles.mapSectionTitle}>Delivery PIN codes</Text>
    <View style={styles.pinRow}>
      {zones.filter(item => item.id === 'zone-jadcherla' || item.pincodes?.length).map(item => <TouchableOpacity key={item.id} disabled={saving}
        accessibilityRole="button" accessibilityState={{ selected: item.id === zone.id }}
        style={[styles.filterChip, item.id === zone.id && styles.filterChipActive]}
        onPress={() => { setZoneId(item.id); setPin(''); setError(''); }}>
        <Text style={[styles.filterChipText, item.id === zone.id && styles.filterChipTextActive]}>{item.name}</Text>
      </TouchableOpacity>)}
    </View>
    {zone ? <>
      <View style={styles.pinRow}>
        <TextInput accessibilityLabel={`New PIN code for ${zone.name}`} placeholder="6-digit PIN code"
          keyboardType="number-pad" editable={!saving} value={pin} onChangeText={setPin}
          style={[styles.formInput, { flex: 1, minWidth: 128, minHeight: 44 }]} />
        <StoreButton icon="add" label="Add PIN" disabled={saving || !/^[1-9]\d{5}$/.test(pin.trim())}
          onPress={() => save(pin.trim())} />
      </View>
      {error ? <AdminNotice message={error} /> : null}
      <View style={styles.pinRow}>
        {zone.pincodes?.length ? zone.pincodes.map(value =>
          <TouchableOpacity key={value} accessibilityLabel={`Delete PIN code ${value}`} accessibilityRole="button"
            disabled={saving} style={styles.pinChip} onPress={() => confirmDelete(value)}>
            <Text style={styles.filterChipText}>{value}</Text>
            <Ionicons name="trash-outline" size={16} color={C.ink} />
          </TouchableOpacity>) : <Text style={styles.dateLabel}>No PIN codes available in this zone.</Text>}
      </View>
    </> : <Text style={styles.dateLabel}>No delivery zones available.</Text>}
  </View>;
}

export default function AdminScreen({ section }) {
  const insets = useSafeAreaInsets();
  const { contentWidth } = useAdminLayout();
  const { day: targetDay, status, stop, collection } = useLocalSearchParams();
  const day = targetDay === '1' ? 1 : 0;
  const date = deliveryDate(day);
  const manifestStatus = typeof status === 'string' && Object.hasOwn(statusInfo, status) ? status : 'all';
  const collectionFilter = typeof collection === 'string' && Object.hasOwn(collectionLabels, collection) ? collection : '';
  const [manifestQuery, setManifestQuery] = useState('');
  const [manifestPagination, setManifestPagination] = useState(null);
  const [title, detail] = pageInfo[section];
  const [assigningStop, setAssigningStop] = useState(null);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const saveAssignmentLock = useRef(false);
  const loadVersion = useRef(0);
  const pageScroll = useRef(null);
  const manifestPosition = useRef(0);
  const { profile } = useAuth();

  const [metrics, setMetrics] = useState(null);
  const [manifest, setManifest] = useState([]);
  const [manifestDate, setManifestDate] = useState(null);
  const [manifestDrivers, setManifestDrivers] = useState([]);
  const [mapData, setMapData] = useState(null);
  const [blueprintData, setBlueprintData] = useState(null);
  const [heroCards, setHeroCards] = useState([]);
  const [showAddCardModal, setShowAddCardModal] = useState(false);
  const [newCardForm, setNewCardForm] = useState(CARD_PRESETS[0]);
  const [savingCard, setSavingCard] = useState(false);
  const [cardError, setCardError] = useState('');
  const saveCardLock = useRef(false);
  const [editingCardId, setEditingCardId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Filters
  const [selectedZone, setSelectedZone] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Selected Marker for Customer Drawer
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Blueprint Printable Modal
  const [showBlueprintModal, setShowBlueprintModal] = useState(false);
  const mapRef = useRef(null);
  const [printing, setPrinting] = useState(false);
  const [blueprintPaperSize, setBlueprintPaperSize] = useState('A4 Landscape');
  const [blueprintTheme, setBlueprintTheme] = useState('blueprint'); // 'blueprint' or 'print-white'

  // Zone Assignment Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningZone, setAssigningZone] = useState(null);

  const loadData = useCallback(async signal => {
    if (section === 'fleet') return;
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError('');
    try {
      if (section === 'storefront') {
        const { cards } = await api.getHeroCards();
        if (version === loadVersion.current) setHeroCards(cards);
      } else {
        const [metRes, manRes, mapRes, blueRes] = await Promise.all([
          api.getAdminMetrics(date, signal),
          section === 'manifest' ? api.getAdminManifest(date, signal) : null,
          section === 'zones' ? api.getAdminCustomerMap({ date, zone: selectedZone, status: selectedStatus }, signal) : null,
          section === 'zones' ? api.getAdminBlueprint({ date, zone: selectedZone }, signal) : null
        ]);
        if (version !== loadVersion.current) return;
        setMetrics(metRes.metrics);
        if (manRes) {
          setManifest(manRes.manifest);
          setManifestDate(manRes.date);
          setManifestDrivers(manRes.drivers || []);
        }
        if (mapRes) {
          setMapData(mapRes);
          setBlueprintData(blueRes);
          setSelectedCustomer(null);
        }
      }
    } catch (err) {
      if (version === loadVersion.current) setLoadError(err.message);
    } finally {
      if (version === loadVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [section, date, selectedZone, selectedStatus]);

  const handleDeleteHeroCard = (cardId, cardTitle) => {
    Alert.alert(
      'Delete Showcase Card?',
      `Are you sure you want to remove "${cardTitle.replace('\n', ' ')}"? It will disappear from customer home screens.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Card',
          style: 'destructive',
          onPress: async () => {
            try {
              const { cards } = await api.deleteHeroCard(cardId);
              setHeroCards(cards);
              setFeedback({ message: 'Showcase card removed.' });
            } catch (err) {
              setFeedback({ message: err.message || 'Could not delete card.', failure: true });
            }
          }
        }
      ]
    );
  };

  const handleSaveHeroCard = async () => {
    if (saveCardLock.current) return;
    if (!newCardForm.title?.trim()) {
      setCardError('Enter a title for the card.');
      return;
    }
    saveCardLock.current = true;
    setCardError('');
    setSavingCard(true);
    try {
      const res = await api.saveHeroCard({
        ...newCardForm,
        title: newCardForm.title.trim(),
        detail: newCardForm.detail?.trim() || 'Fresh farm specialty',
        tag: (newCardForm.tag?.trim() || 'FEATURED').toUpperCase(),
        price: String(newCardForm.price ?? '').trim() || null,
      }, editingCardId);

      setHeroCards(res.cards);
      setShowAddCardModal(false);
      setFeedback({ message: 'Showcase card saved. Enable Promotions in Home screen settings to display up to six cards.' });
    } catch (err) {
      setCardError(err.message || 'Could not save the card.');
    } finally {
      saveCardLock.current = false;
      setSavingCard(false);
    }
  };

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => {
      loadVersion.current++;
      controller.abort();
    };
  }, [loadData]));

  const onRefresh = () => {
    setRefreshing(true);
    void loadData();
  };

  // Convert GPS Coordinates to 2D Map Percentage Positions
  const projectCoords = (lat, lng, mapWidth, mapHeight) => {
    const xPct = (lng - GEO_BOUNDS.minLng) / (GEO_BOUNDS.maxLng - GEO_BOUNDS.minLng);
    const yPct = (GEO_BOUNDS.maxLat - lat) / (GEO_BOUNDS.maxLat - GEO_BOUNDS.minLat);
    const clampedX = Math.max(0.04, Math.min(0.96, xPct)) * mapWidth;
    const clampedY = Math.max(0.06, Math.min(0.94, yPct)) * mapHeight;
    return { x: clampedX, y: clampedY };
  };

  // Nearby stops share a numbered label on the print schematic. Unlocated stops stay in the directory.
  const blueprintPins = [];
  for (const stop of blueprintData?.customerList || []) {
    const { lat, lng } = stop.point || {};
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const { x, y } = projectCoords(lat, lng, 100, 240);
    const nearby = blueprintPins.find(pin => Math.abs(pin.x - x) < 10 && Math.abs(pin.y - y) < 26);
    if (nearby) nearby.numbers.push(stop.sequence);
    else blueprintPins.push({ x, y, id: stop.id, symbol: stop.symbol, numbers: [stop.sequence] });
  }

  const handleAssign = async driverId => {
    if (saveAssignmentLock.current || (!assigningZone && !assigningStop)) return;
    saveAssignmentLock.current = true;
    setAssignmentError('');
    setSavingAssignment(true);
    try {
      const payload = assigningStop
        ? { type: assigningStop.type, id: assigningStop.sourceId, driverId }
        : { type: 'zone', id: assigningZone, driverId };
      const result = await api.assignZoneOrDriver(payload);
      setShowAssignModal(false);
      setAssigningStop(null);
      setAssigningZone(null);
      setFeedback({ message: result.message });
      void loadData();
    } catch (err) {
      setAssignmentError(err.message || 'Could not assign the van.');

    } finally {
      saveAssignmentLock.current = false;
      setSavingAssignment(false);
    }
  };

  const handlePrintBlueprint = async () => {
    if (printing || !blueprintData) return;
    setPrinting(true);
    try {
      await printBlueprint(mapRef, blueprintData, blueprintPaperSize);
    } catch (error) {
      if (error.code !== 'ERR_PRINT_CANCELLED' && !/did not complete printing/i.test(error.message)) {
        Alert.alert('Dispatch', 'Could not print the dispatch blueprint.');
      }
    } finally {
      setPrinting(false);
    }
  };

  const mapCanvasWidth = Math.min(Math.max(contentWidth - (contentWidth < 600 ? 60 : 108), 220), 740);
  const mapCanvasHeight = 360;

  const dateReady = (section === 'manifest' ? manifestDate : mapData?.date) === date && !loadError;
  const assignmentDrivers = (section === 'manifest' ? manifestDrivers : mapData?.drivers?.filter(driver => driver.active)) || [];
  const query = manifestQuery.trim().toLowerCase();
  const filterKey = JSON.stringify([date, query, manifestStatus, stop, collectionFilter]);
  const visibleManifest = dateReady ? manifest.filter(item => {
    if (stop && item.id !== stop) return false;
    if (manifestStatus === 'unassigned' && (item.statusCode !== 'pending' || item.driverId)) return false;
    if (!['unassigned', 'all', item.statusCode].includes(manifestStatus)) return false;
    if (collectionFilter && collectionState(item) !== collectionFilter) return false;
    return !query || [item.sourceId, item.recipient, item.phone, item.address, item.zone, item.van, item.assignedDriver, item.product]
      .some(value => String(value ?? '').toLowerCase().includes(query));
  }) : [];

  const tableLayout = contentWidth >= 850;
  const lastPage = Math.max(1, Math.ceil(visibleManifest.length / manifestPageSize));
  const page = manifestPagination?.key === filterKey ? Math.min(manifestPagination.page, lastPage) : 1;
  const firstStop = (page - 1) * manifestPageSize;
  const pageStops = visibleManifest.slice(firstStop, firstStop + manifestPageSize);
  const resetManifest = () => {
    setManifestQuery('');
    setManifestPagination(null);
    router.setParams({ status: 'all', stop: '', collection: '' });
  };

  const actions = section === 'fleet' ? null : <>
    {section === 'zones' ? <StoreButton icon="print-outline" label="Print blueprint"
      disabled={!dateReady || !blueprintData} onPress={() => setShowBlueprintModal(true)} /> : null}
    <StoreButton icon="refresh-outline" label="Refresh" tone="light" disabled={loading} onPress={() => loadData()} />
  </>;

  return (
    <View style={styles.container}>
      <AdminPage title={title} detail={detail} actions={actions} scrollRef={pageScroll}
        refreshControl={section === 'fleet' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.forest} />}>
        <Feedback {...feedback} />
        {section === 'fleet' ? <DeliveryTracking key={profile?.id || 'demo'} dispatch /> : null}

        {section !== 'fleet' && loading ? <AdminLoading label={section === 'storefront' ? 'Loading showcase cards' : 'Loading dispatch'} /> : null}
        {section !== 'fleet' && loadError ? <AdminNotice message={loadError} onRetry={() => loadData()} /> : null}

        {section === 'manifest' || section === 'zones' ? <View style={styles.workspaceActions}>
          {[['Today', 0], ['Tomorrow', 1]].map(([label, value]) => <StoreButton key={value} label={label} selected={day === value}
            tone={day === value ? 'primary' : 'light'} onPress={() => router.setParams({ day: String(value), stop: '' })} />)}
          <Text style={styles.dateLabel}>{deliveryLabel(date)}</Text>
        </View> : null}

        {section === 'manifest' && dateReady && metrics ? <View style={styles.kpiGrid}>
          {[
            ['Scheduled bottles', metrics.tomorrowScheduledBottles, `${metrics.tomorrowVolumeLitres} L`],
            ['Active vans', metrics.activeDriversCount, 'Available for dispatch'],
            ['Cash to collect', money(metrics.pendingCODAmount), 'Cash on delivery'],
            ['Cash collected', money(metrics.collectedCODAmount), 'Recorded by courier']
          ].map(([label, value, detail]) => <View key={label} style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{label}</Text>
            <Text style={styles.kpiNum}>{value}</Text>
            <Text style={styles.kpiNote}>{detail}</Text>
          </View>)}
        </View> : null}

        {/* =========================================================================
            SECTION: HOME SHOWCASE CARDS (ANIMATED HERO PROMOTIONS)
            ========================================================================= */}
        {section === 'storefront' && !loadError && (!loading || heroCards.length > 0) ? <View style={styles.showcaseSectionCard}>
          <View style={styles.showcaseSectionHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.mapSectionTitle}>Featured cards</Text>
              <Text style={styles.showcaseSectionSubtitle}>{heroCards.length} saved · Up to 6 shown when Promotions is enabled</Text>
            </View>
            <TouchableOpacity
              style={styles.addCardBtn}
              accessibilityRole="button"
              accessibilityLabel="Add showcase card"
              onPress={() => {
                setNewCardForm(CARD_PRESETS[0]);
                setCardError('');
                setEditingCardId(null);
                setShowAddCardModal(true);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={16} color={Colors.white} />
              <Text style={styles.addCardBtnText}>Add Card</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.showcaseCardsList}>
            {heroCards.length === 0 ? (
              <View style={styles.emptyCardsBox}>
                <Ionicons name="images-outline" size={26} color={Colors.textSecondary} />
                <Text style={styles.emptyCardsText}>No showcase cards.</Text>
              </View>
            ) : (
              heroCards.map((card, idx) => (
                <View key={card.id || idx} style={styles.heroAdminCardItem}>
                  <View style={[styles.heroAdminCardThumb, { backgroundColor: card.bg || Colors.primaryDark }]}>
                    <Image
                      source={photoSource(card.image || '/assets/morning-milk.jpg')}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />
                  </View>
                  <View style={styles.heroAdminCardBody}>
                    <View style={styles.heroAdminCardTagRow}>
                      <View style={[styles.adminTagBadge, { backgroundColor: card.badgeBg || 'rgba(0,0,0,0.5)' }]}>
                        <Ionicons name={card.tagIcon || 'sparkles'} size={9} color={card.badgeColor || '#FFFFFF'} />
                        <Text style={[styles.adminTagText, { color: card.badgeColor || '#FFFFFF' }]}>
                          {card.tag}
                        </Text>
                      </View>
                      {card.price ? (
                        <Text style={styles.adminCardPrice}>₹{card.price}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.heroAdminCardTitle} numberOfLines={1}>
                      {card.title.replace('\n', ' ')}
                    </Text>
                    <Text style={styles.heroAdminCardDetail} numberOfLines={1}>
                      {card.detail}
                    </Text>
                  </View>
                  <StoreButton tone="light" iconOnly icon="pencil-outline" label={`Edit ${card.title}`} onPress={() => {
                    setCardError('');
                    setEditingCardId(card.id);
                    setNewCardForm({ ...card, price: card.price == null ? '' : String(card.price) });
                    setShowAddCardModal(true);
                  }} />
                  <TouchableOpacity
                    onPress={() => handleDeleteHeroCard(card.id, card.title)}
                    style={styles.deleteCardBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${card.title}`}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={17} color={Colors.terracotta} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        </View> : null}

        {/* =========================================================================
            SECTION 1: INTERACTIVE TOWN-WIDE CUSTOMER DISTRIBUTION MAP
            ========================================================================= */}
        {section === 'zones' && dateReady ? <>
          <DeliveryPincodes zones={mapData.zones} onChange={zones => setMapData(current => ({ ...current, zones }))} />
          <View style={styles.mapSectionCard}>
          <View style={styles.mapSectionHeader}>
            <View>
              <Text style={styles.mapSectionTitle}>Delivery map</Text>
              <Text style={styles.dateLabel}>Route schematic</Text>
            </View>
            <View style={styles.countsPillsRow}>
              <View style={[styles.countPill, { backgroundColor: Colors.pastureSoft }]}>
                <View style={[styles.countDot, { backgroundColor: Colors.pasture }]} />
                <Text style={styles.countPillText}>{mapData?.counts?.delivered || 0} Done</Text>
              </View>
              <View style={[styles.countPill, { backgroundColor: Colors.amberSoft }]}>
                <View style={[styles.countDot, { backgroundColor: Colors.amber }]} />
                <Text style={styles.countPillText}>{mapData?.counts?.pending ?? 0} Pending</Text>
              </View>
            </View>
          </View>

          {/* Filter Bar: Zones */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={styles.filterContent}
          >
            {[{ id: 'all', label: 'All zones' }, ...(mapData?.zones || []).map(zone => ({ id: zone.id, label: zone.name }))].map(z => (
              <TouchableOpacity
                key={z.id}
                style={[
                  styles.filterChip,
                  selectedZone === z.id && styles.filterChipActive
                ]}
                onPress={() => setSelectedZone(z.id)}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.filterChipText,
                  selectedZone === z.id && styles.filterChipTextActive
                ]}>
                  {z.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Status Filter Tabs */}
          <View style={styles.statusTabsRow}>
            {[
              { id: 'all', label: 'All stops' },
              { id: 'pending', label: 'Pending' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'failed', label: 'Issues' }
            ].map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[
                  styles.statusTab,
                  selectedStatus === s.id && styles.statusTabActive
                ]}
                onPress={() => setSelectedStatus(s.id)}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.statusTabText,
                  selectedStatus === s.id && styles.statusTabTextActive
                ]}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Interactive Town Vector Map Canvas */}
          <View style={[styles.mapCanvas, { width: mapCanvasWidth, height: mapCanvasHeight }]}>
            {/* Blueprint Grid Lines Background */}
            <View style={StyleSheet.absoluteFill}>
              {Array.from({ length: 9 }).map((_, i) => (
                <View key={`h-${i}`} style={[styles.gridLineH, { top: (mapCanvasHeight / 8) * i }]} />
              ))}
              {Array.from({ length: 9 }).map((_, i) => (
                <View key={`v-${i}`} style={[styles.gridLineV, { left: (mapCanvasWidth / 8) * i }]} />
              ))}
            </View>

            {/* Major Arterial Roads & Corridor Landmarks */}
            <View style={styles.roadORR} />
            <View style={styles.roadHitecMain} />
            <View style={styles.roadMumbaiHwy} />

            {/* Geographical Region Watermark Labels */}
            <Text style={[styles.geoLabel, { top: 38, left: 24 }]}>KONDAPUR / RAGHAVENDRA</Text>
            <Text style={[styles.geoLabel, { top: 120, right: 30 }]}>MADHAPUR / HITEC</Text>
            <Text style={[styles.geoLabel, { bottom: 90, right: 40 }]}>JUBILEE HILLS / RD 36</Text>
            <Text style={[styles.geoLabel, { bottom: 35, left: 30 }]}>GACHIBOWLI / FINANCIAL DIST</Text>

            {/* Render Central Depot Marker */}
            {(() => {
              const depot = mapData?.markers?.find(m => m.isDepot);
              if (!depot) return null;
              const pos = projectCoords(depot.coordinates?.lat, depot.coordinates?.lng, mapCanvasWidth, mapCanvasHeight);
              return (
                <View key="depot" style={[styles.depotMarker, { left: pos.x - 18, top: pos.y - 18 }]}>
                  <Text style={{ fontSize: 16 }}>🏭</Text>
                  <View style={styles.depotPill}>
                    <Text style={styles.depotPillText}>CENTRAL DEPOT</Text>
                  </View>
                </View>
              );
            })()}

            {/* Render Customer Delivery Markers with Milk Bottle / Glass */}
            {mapData?.markers?.filter(m => !m.isDepot && m.coordinates).map((customer) => {
              const pos = projectCoords(customer.coordinates?.lat, customer.coordinates?.lng, mapCanvasWidth, mapCanvasHeight);
              const isSelected = selectedCustomer?.id === customer.id;
              const isDelivered = customer.markerStatus === 'delivered';
              const isIssue = customer.markerStatus === 'failed';
              const isPaused = customer.markerStatus === 'paused';

              let markerBorderColor = Colors.amber;
              let markerBg = Colors.amberSoft;
              if (isDelivered) {
                markerBorderColor = Colors.pasture;
                markerBg = Colors.pastureSoft;
              } else if (isIssue) {
                markerBorderColor = Colors.terracotta;
                markerBg = Colors.terracottaSoft;
              } else if (isPaused) {
                markerBorderColor = '#9CA3AF';
                markerBg = '#F3F4F6';
              }

              return (
                <TouchableOpacity
                  key={customer.id}
                  style={[
                    styles.customerMarker,
                    {
                      left: pos.x - 17,
                      top: pos.y - 17,
                      borderColor: markerBorderColor,
                      backgroundColor: markerBg,
                      transform: [{ scale: isSelected ? 1.25 : 1 }]
                    },
                    isSelected && styles.customerMarkerSelected
                  ]}
                  onPress={() => setSelectedCustomer(customer)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.markerSymbolText}>{customer.symbol || '🍼'}</Text>

                  {/* Micro indicator dot */}
                  <View style={[
                    styles.markerStatusDot,
                    { backgroundColor: markerBorderColor }
                  ]} />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Map Legend */}
          <View style={styles.mapLegendBar}>
            <View style={styles.legendItem}>
              <Text style={{ fontSize: 14 }}>🍼</Text>
              <Text style={styles.legendText}>A2 Cow</Text>
            </View>
            <View style={styles.legendItem}>
              <Text style={{ fontSize: 14 }}>🥛</Text>
              <Text style={styles.legendText}>Buffalo</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.pasture }]} />
              <Text style={styles.legendText}>Delivered</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.amber }]} />
              <Text style={styles.legendText}>En Route</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: Colors.terracotta }]} />
              <Text style={styles.legendText}>Issue</Text>
            </View>
          </View>

          {/* Interactive Customer Drawer (Reveals upon tapping any bottle marker) */}
          {selectedCustomer ? (
            <View style={styles.customerDrawer}>
              <View style={styles.drawerHeader}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 18 }}>{selectedCustomer.symbol}</Text>
                    <Text style={styles.drawerName}>{selectedCustomer.name}</Text>
                  </View>
                  <Text style={styles.drawerLocality}>📍 {selectedCustomer.landmark}</Text>
                  <Text style={styles.drawerAddress}>{selectedCustomer.address}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedCustomer(null)}
                  style={styles.drawerCloseBtn}
                >
                  <Ionicons name="close" size={18} color={Colors.primary} />
                </TouchableOpacity>
              </View>

              <View style={styles.drawerSpecsRow}>
                <View style={styles.drawerSpecItem}>
                  <Text style={styles.drawerSpecLabel}>PRODUCT & VOLUME</Text>
                  <Text style={styles.drawerSpecValue}>{selectedCustomer.product}</Text>
                  <Text style={styles.drawerSpecHighlight}>{selectedCustomer.quantity}</Text>
                </View>
                <View style={styles.drawerSpecDivider} />
                <View style={styles.drawerSpecItem}>
                  <Text style={styles.drawerSpecLabel}>ASSIGNED DRIVER</Text>
                  <Text style={styles.drawerSpecValue}>{selectedCustomer.assignedDriver}</Text>
                  <Text style={styles.drawerSpecSub}>{selectedCustomer.van}</Text>
                </View>
                <View style={styles.drawerSpecDivider} />
                <View style={styles.drawerSpecItem}>
                  <Text style={styles.drawerSpecLabel}>STATUS</Text>
                  <Text style={[
                    styles.drawerStatusBadge,
                    selectedCustomer.markerStatus === 'delivered' && { color: Colors.pastureDark },
                    selectedCustomer.markerStatus === 'failed' && { color: Colors.terracotta }
                  ]}>
                    {selectedCustomer.markerStatus?.toUpperCase()}
                  </Text>
                  <Text style={styles.drawerSpecSub}>
                    {selectedCustomer.isCOD ? `COD ₹${selectedCustomer.amountToCollect}` : 'Subscription'}
                  </Text>
                </View>
              </View>

              <View style={styles.drawerNotesBox}>
                <Text style={styles.drawerNotesLabel}>SPECIAL INSTRUCTIONS:</Text>
                <Text style={styles.drawerNotesText}>{selectedCustomer.instructions}</Text>
              </View>

              <View style={styles.drawerActionBtns}>
                <TouchableOpacity
                  style={styles.drawerCallBtn}
                  disabled={!dialNumber(selectedCustomer.phone)}
                  onPress={() => callCustomer(selectedCustomer.phone)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="call" size={16} color={Colors.primary} />
                  <Text style={styles.drawerCallBtnText}>Call Customer</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.drawerNavBtn}
                  disabled={!destination(selectedCustomer)}
                  onPress={() => openMaps(selectedCustomer)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="navigate" size={16} color={Colors.white} />
                  <Text style={styles.drawerNavBtnText}>View on Google Maps</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.noMarkerSelectedBox}>
              <Ionicons name="finger-print" size={20} color={Colors.amberDark} />
              <Text style={styles.noMarkerSelectedText}>
                Tap any milk bottle (🍼) or glass (🥛) on the map to inspect customer details & driver route.
              </Text>
            </View>
          )}
        </View>

        {/* =========================================================================
            SECTION 2: ZONE CONCENTRATION & FLEET ALLOCATION
            ========================================================================= */}
        <View style={styles.zoneSectionCard}>
          <View style={styles.zoneHeaderRow}>
            <View>
              <Text style={styles.mapSectionTitle}>Zone assignments</Text>
            </View>
            <TouchableOpacity
              style={styles.assignDriverBtn}
              accessibilityRole="button"
              accessibilityLabel="Reassign zone"
              onPress={() => { setAssignmentError(''); setAssigningStop(null); setAssigningZone(null); setShowAssignModal(true); }}
              activeOpacity={0.85}
            >
              <Ionicons name="swap-horizontal" size={14} color={Colors.primary} />
              <Text style={styles.assignDriverBtnText}>Reassign</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.zoneGrid}>
            {(metrics?.zoneBreakdown || []).map(z => (
              <View key={z.id} style={styles.zoneTile}>
                <View style={styles.zoneTileTop}>
                  <Text style={styles.zoneTileName}>{z.name}</Text>
                  <Text style={styles.zoneTileStops}>{z.customersCount} stops</Text>
                </View>
                <Text style={styles.zoneTileVolume}>{z.litres} L</Text>
                <View style={styles.zoneTileDriverBox}>
                  <Ionicons name="car" size={13} color={Colors.pastureDark} />
                  <Text style={styles.zoneTileDriver}>{z.van || 'Unassigned'}</Text>
                </View>
              </View>
            ))}
          </View>
        </View></> : null}

        {/* =========================================================================
            SECTION 3: DAWN DISPATCH MANIFEST SHEET
            ========================================================================= */}
        {section === 'manifest' && dateReady ? <View style={styles.manifestCard}
          onLayout={event => { manifestPosition.current = event.nativeEvent.layout.y; }}>
          <View style={styles.manifestHeader}>
            <Text accessibilityRole="header" style={styles.manifestTitle}>Scheduled stops</Text>
            <AdminBadge label={`${visibleManifest.length} of ${manifest.length}`} tone="success" />
          </View>
          <View style={styles.manifestFilters}>
            <View style={styles.searchField}>
              <Ionicons name="search-outline" size={18} color={C.muted} />
              <TextInput accessibilityLabel="Search delivery stops" placeholder="Search recipient, address, product, or van"
                placeholderTextColor={C.muted} maxLength={100} value={manifestQuery} onChangeText={setManifestQuery}
                style={styles.searchInput} />
              {manifestQuery ? <StoreButton label="Clear delivery search" icon="close" iconOnly tone="ghost"
                onPress={() => setManifestQuery('')} /> : null}
            </View>
            <View style={styles.workspaceActions}>
              {Object.entries(statusInfo).map(([key, [label]]) => <StoreButton key={key} label={label}
                selected={manifestStatus === key} tone={manifestStatus === key ? 'primary' : 'light'}
                onPress={() => router.setParams({ status: key, stop: '' })} />)}
            </View>
            <View style={styles.workspaceActions}>
              {Object.entries(collectionLabels).map(([key, label]) => <StoreButton key={key} label={label}
                icon="wallet-outline" selected={collectionFilter === key} tone={collectionFilter === key ? 'primary' : 'ghost'}
                onPress={() => router.setParams({ collection: collectionFilter === key ? '' : key, stop: '' })} />)}
              {stop || manifestStatus !== 'all' || query || collectionFilter ?
                <StoreButton label="Reset filters" tone="light" icon="close" onPress={resetManifest} /> : null}
            </View>
          </View>
          {!visibleManifest.length ? <AdminEmpty icon="clipboard-outline"
            title={manifest.length ? 'No matching stops' : 'No scheduled stops'}
            detail={manifest.length ? 'Change the search or filters to see more stops.' : 'There are no deliveries scheduled for this date.'} /> : null}
          {tableLayout && pageStops.length ? <View style={styles.manifestColumns}>
            <Text style={[styles.stopCopy, styles.columnLabel]}>Recipient</Text>
            <Text style={[styles.stopCopy, styles.columnLabel]}>Delivery</Text>
            <Text style={[styles.stopCopy, styles.columnLabel]}>Status and route</Text>
          </View> : null}
          {pageStops.map(item => {
            const [label, tone] = item.statusCode === 'pending' && !item.driverId ? statusInfo.unassigned
              : statusInfo[item.statusCode] ?? [item.status, 'quiet'];
            const payment = collectionState(item);
            const cashLabel = payment === 'paid' ? 'Paid' : payment === 'due' ? `${money(item.amountDue)} COD` : 'Uncollected';
            return <View key={item.id} style={[styles.manifestRow, tableLayout && styles.manifestRowWide]}>
              <View style={styles.stopCopy}>
                <View style={styles.rowTop}>
                  <Text style={styles.recipientName}>{item.recipient}</Text>
                  {!tableLayout ? <AdminBadge label={label} tone={tone} /> : null}
                </View>
                <Text style={styles.recipientAddress}>{item.address}</Text>
                {item.landmark ? <Text style={styles.dateLabel}>{item.landmark}</Text> : null}
                <Text style={styles.recipientDriver}>{item.driverId ? `${item.assignedDriver} · ${item.van}` : 'No van assigned'}</Text>
              </View>
              <View style={styles.stopCopy}>
                <Text style={styles.itemProduct}>{item.product} · {item.quantity}</Text>
                <Text style={styles.dateLabel}>{item.slot}{payment ? ` · ${cashLabel}` : ''}</Text>
                {item.items?.map((pack, index) => <Text key={pack.variantId || index} style={styles.dateLabel}>
                  {pack.quantity} × {pack.name}{pack.label ? ` · ${pack.label}` : ''}
                </Text>)}
              </View>
              <View style={styles.stopCopy}>
                {tableLayout ? <AdminBadge label={label} tone={tone} /> : null}
                {item.statusCode === 'issue' ? <Text style={styles.issueText}>{item.status}</Text> : null}
                <View style={styles.workspaceActions}>
                  {item.statusCode === 'pending' ? <StoreButton tone={item.driverId ? 'light' : 'primary'} icon="swap-horizontal-outline"
                    label={item.type === 'subscription' ? 'Assign subscription route' : 'Assign van'}
                    onPress={() => { setAssignmentError(''); setAssigningStop(item); setAssigningZone(null); setShowAssignModal(true); }} /> : null}
                  {item.driverId ? <StoreButton tone="ghost" icon="navigate-outline" label="Open courier route"
                    href={{ pathname: '/courier', params: { driverId: item.driverId, day: String(day) } }} /> : null}
                </View>
              </View>
            </View>;
          })}
          {lastPage > 1 ? <View style={styles.manifestFooter}>
            <Text style={styles.dateLabel}>Showing {firstStop + 1}–{firstStop + pageStops.length} of {visibleManifest.length} stops</Text>
            <Pager page={page} hasMore={page < lastPage} onChange={next => {
              setManifestPagination({ key: filterKey, page: next });
              pageScroll.current?.scrollTo({ y: manifestPosition.current, animated: false });
            }} />
          </View> : null}
        </View> : null}
      </AdminPage>

      {/* =========================================================================
          BLUEPRINT-STYLE PRINTABLE MAP MODAL (A4 / A3 ARCHITECTURAL PRINTING)
          ========================================================================= */}
      <Modal
        visible={showBlueprintModal}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowBlueprintModal(false)}
      >
        <View style={[
          styles.blueprintModalContainer,
          blueprintTheme === 'blueprint' ? styles.bgBlueprintNavy : styles.bgPrintWhite,
          { paddingTop: insets.top }
        ]}>
          {/* Blueprint Action Toolbar */}
          <View style={[
            styles.blueprintToolbar,
            blueprintTheme === 'blueprint' ? styles.toolbarNavy : styles.toolbarWhite
          ]}>
            <TouchableOpacity
              onPress={() => setShowBlueprintModal(false)}
              accessibilityRole="button"
              accessibilityLabel="Close blueprint"
              style={styles.blueprintCloseBtn}
            >
              <Ionicons name="arrow-back" size={22} color={blueprintTheme === 'blueprint' ? Colors.white : Colors.primary} />
            </TouchableOpacity>

            <View style={{ alignItems: 'center' }}>
              <Text style={[styles.blueprintToolTitle, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: Colors.primary }]}>
                MASTER BLUEPRINT DISPATCH SHEET
              </Text>
              <Text style={[styles.blueprintToolSub, blueprintTheme === 'blueprint' ? { color: Colors.textLightMuted } : { color: Colors.textMuted }]}>
                Scale 1:25,000 · Print preview
              </Text>
            </View>

            {/* Print Trigger Button */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Print Map"
              accessibilityState={{ disabled: !blueprintData || printing }}
              style={styles.printActionBtn}
              onPress={handlePrintBlueprint}
              disabled={!blueprintData || printing}
              activeOpacity={0.85}
            >
              <Ionicons name="print" size={16} color={Colors.white} />
              <Text style={styles.printActionBtnText}>Print Map</Text>
            </TouchableOpacity>
          </View>

          {/* Format & Theme Selectors */}
          <View style={styles.blueprintFormatBar}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {['A4 Landscape', 'A4 Portrait', 'A3 Landscape'].map((fmt) => (
                <TouchableOpacity
                  key={fmt}
                  style={[
                    styles.fmtPill,
                    blueprintPaperSize === fmt && styles.fmtPillActive
                  ]}
                  onPress={() => setBlueprintPaperSize(fmt)}
                >
                  <Text style={[
                    styles.fmtPillText,
                    blueprintPaperSize === fmt && styles.fmtPillTextActive
                  ]}>{fmt}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.themeToggleBtn}
              onPress={() => setBlueprintTheme(blueprintTheme === 'blueprint' ? 'print-white' : 'blueprint')}
            >
              <Ionicons
                name={blueprintTheme === 'blueprint' ? 'sunny' : 'moon'}
                size={14}
                color={blueprintTheme === 'blueprint' ? Colors.amberLight : Colors.primary}
              />
              <Text style={[styles.themeToggleText, { color: blueprintTheme === 'blueprint' ? Colors.amberLight : Colors.primary }]}>
                {blueprintTheme === 'blueprint' ? 'Cyan Blueprint' : 'Ink-Saver White'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Printable Document Scroll Area */}
          <ScrollView
            style={styles.blueprintScroll}
            contentContainerStyle={styles.blueprintScrollContent}
            showsVerticalScrollIndicator={true}
          >
            <View nativeID="milkbee-print-blueprint" style={[
              styles.blueprintSheet,
              blueprintTheme === 'blueprint' ? styles.sheetBlueprintNavy : styles.sheetPrintWhite
            ]}>
              {/* Architectural Title Block */}
              <View style={[
                styles.archTitleBlock,
                blueprintTheme === 'blueprint' ? styles.archBorderCyan : styles.archBorderDark
              ]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.archOrg, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: Colors.amberDark }]}>
                    DAILY MILK ARTISAN ESTATE FARMSTEAD · LOGISTICS ENGINEERING DESK
                  </Text>
                  <Text style={[styles.archMainTitle, blueprintTheme === 'blueprint' ? { color: '#FFFFFF' } : { color: '#000000' }]}>
                    TOWN-WIDE MILK DISTRIBUTION MASTER BLUEPRINT
                  </Text>
                  <Text style={[styles.archSubtitle, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.8)' } : { color: '#333333' }]}>
                    Delivery routes · Target Dispatch: {blueprintData?.blueprintMeta?.targetDate || 'Tomorrow Dawn'}
                  </Text>
                </View>
                <View style={styles.archSpecsCol}>
                  <Text style={[styles.archSpecText, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000000' }]}>
                    SCALE: 1:25,000
                  </Text>
                  <Text style={[styles.archSpecText, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.8)' } : { color: '#444444' }]}>
                    DEPOT: {blueprintData?.blueprintMeta?.depot || '—'}
                  </Text>
                  <Text style={[styles.archSpecText, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.8)' } : { color: '#444444' }]}>
                    CHILLER: {metrics?.coldChainTempC != null ? metrics.coldChainTempC + '°C' : '—'}
                  </Text>
                </View>
              </View>

              {/* Map Blueprint Grid with Plotted Milk Markers */}
              <View ref={mapRef} collapsable={false} style={[
                styles.blueprintMapBox,
                blueprintTheme === 'blueprint' ? styles.mapBoxNavy : styles.mapBoxWhite
              ]}>
                {/* Architectural Coordinate Grid Lines */}
                <View style={StyleSheet.absoluteFill}>
                  {Array.from({ length: 8 }).map((_, i) => (
                    <View
                      key={`bh-${i}`}
                      style={[
                        styles.gridLineH,
                        {
                          top: (240 / 7) * i,
                          borderColor: blueprintTheme === 'blueprint' ? Colors.goldLine : 'rgba(0,0,0,0.1)'
                        }
                      ]}
                    />
                  ))}
                  {Array.from({ length: 8 }).map((_, i) => (
                    <View
                      key={`bv-${i}`}
                      style={[
                        styles.gridLineV,
                        {
                          left: `${i * 100 / 7}%`,
                          borderColor: blueprintTheme === 'blueprint' ? Colors.goldLine : 'rgba(0,0,0,0.1)'
                        }
                      ]}
                    />
                  ))}
                </View>

                {/* Road Corridor Vectors */}
                <View style={[styles.roadORR, { borderColor: blueprintTheme === 'blueprint' ? Colors.goldLine : 'rgba(0,0,0,0.2)' }]} />
                <View style={[styles.roadHitecMain, { borderColor: blueprintTheme === 'blueprint' ? Colors.goldLine : 'rgba(0,0,0,0.2)' }]} />

                {/* Milk Drop Coordinate Symbols */}
                {blueprintPins.map((pin) => {
                  return (
                    <View
                      key={pin.id}
                      style={[
                        styles.blueprintCustPin,
                        { [pin.x > 50 ? 'right' : 'left']: `${Math.max(0, Math.min(pin.x, 100 - pin.x) - 3)}%`,
                          top: pin.y - 12 },
                        blueprintTheme === 'blueprint' ? styles.custPinNavy : styles.custPinWhite
                      ]}
                    >
                      <Text style={{ fontSize: 13 }}>{pin.numbers.length === 1 ? pin.symbol : '●'}</Text>
                      <Text style={[styles.custPinNum, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000000' }]}>
                        {pin.numbers.length > 4 ? `${pin.numbers.length} stops` : '#' + pin.numbers.join(', #')}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Blueprint Legend Bar */}
              <View style={[
                styles.blueprintLegendBox,
                blueprintTheme === 'blueprint' ? styles.legendNavy : styles.legendWhite
              ]}>
                <Text style={[styles.blueprintLegendHeading, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000000' }]}>
                  BLUEPRINT MAP LEGEND & DELIVERY CODES:
                </Text>
                <View style={styles.blueprintLegendRow}>
                  <Text style={[styles.legendItemText, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.85)' } : { color: '#333' }]}>
                    🍼 A2 Gir Cow (Glass)
                  </Text>
                  <Text style={[styles.legendItemText, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.85)' } : { color: '#333' }]}>
                    🥛 Murrah Buffalo (Glass)
                  </Text>
                  <Text style={[styles.legendItemText, { color: Colors.pasture }]}>
                    ● Verified Drop (Green)
                  </Text>
                  <Text style={[styles.legendItemText, { color: Colors.amber }]}>
                    ● En Route (Amber)
                  </Text>
                  <Text style={[styles.legendItemText, { color: Colors.terracotta }]}>
                    ● Issue / Gate Locked (Red)
                  </Text>
                </View>
              </View>

              {/* Printable Customer Reference Table / Manifest */}
              <View style={styles.blueprintTableContainer}>
                <Text style={[styles.tableHeading, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000000' }]}>
                  DISPATCH CUSTOMER REFERENCE DIRECTORY
                </Text>

                <View style={[styles.tableHeader, blueprintTheme === 'blueprint' ? styles.thNavy : styles.thWhite]}>
                  <Text style={[styles.thCell, { width: 32 }]}>#</Text>
                  <Text style={[styles.thCell, { flex: 1.5 }]}>RECIPIENT & ADDRESS</Text>
                  <Text style={[styles.thCell, { flex: 1 }]}>MILK & VOLUME</Text>
                  <Text style={[styles.thCell, { flex: 1 }]}>PAYMENT</Text>
                  <Text style={[styles.thCell, { width: 60 }]}>SIGN-OFF</Text>
                </View>

                {blueprintData?.customerList?.map((cust) => (
                  <View
                    key={cust.id}
                    testID="milkbee-print-stop"
                    style={[
                      styles.tableRow,
                      blueprintTheme === 'blueprint' ? styles.trNavy : styles.trWhite
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 32, fontWeight: '800' }, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000' }]}>
                      {cust.sequence}
                    </Text>
                    <View style={{ flex: 1.5 }}>
                      <Text style={[styles.tdBold, blueprintTheme === 'blueprint' ? { color: '#FFF' } : { color: '#000' }]}>
                        {cust.name}
                      </Text>
                      <Text style={[styles.tdAddress, blueprintTheme === 'blueprint' ? { color: Colors.textLightMuted } : { color: '#444' }]}>
                        {cust.address}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tdCell, blueprintTheme === 'blueprint' ? { color: '#FFF' } : { color: '#000' }]}>
                        {cust.product}
                      </Text>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.amberDark }}>{cust.quantity}</Text>
                    </View>
                    <Text style={[styles.tdCell, { flex: 1 }, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.8)' } : { color: '#333' }]}>
                      {cust.paymentStatus}
                    </Text>
                    <View style={[styles.signBox, blueprintTheme === 'blueprint' ? { borderColor: Colors.goldLine } : { borderColor: '#ccc' }]} />
                  </View>
                ))}
              </View>

              {/* Architectural Signature Box */}
              <View style={[styles.archSignFooter, blueprintTheme === 'blueprint' ? styles.archBorderCyan : styles.archBorderDark]}>
                <View>
                  <Text style={[styles.signLabel, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.6)' } : { color: '#666' }]}>
                    DISPATCH SUPERVISOR SIGNATURE:
                  </Text>
                  <Text style={[styles.signName, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000' }]}>
                    ____________________________
                  </Text>
                </View>
                <View>
                  <Text style={[styles.signLabel, blueprintTheme === 'blueprint' ? { color: 'rgba(255,255,255,0.6)' } : { color: '#666' }]}>
                    FLEET REEFER VAN LEAD:
                  </Text>
                  <Text style={[styles.signName, blueprintTheme === 'blueprint' ? { color: Colors.amberLight } : { color: '#000' }]}>
                    ____________________________
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Reassign Zone Modal */}
      <Modal
        visible={showAssignModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => { if (!savingAssignment) setShowAssignModal(false); }}
      >
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalCard} contentContainerStyle={[styles.modalCardContent, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}
            keyboardShouldPersistTaps="handled" accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{assigningStop ? `Assign ${assigningStop.recipient}` : 'Assign delivery zone'}</Text>
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close assignment" disabled={savingAssignment} onPress={() => setShowAssignModal(false)}>
                <Ionicons name="close" size={22} color={Colors.primary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>{assigningStop?.type === 'subscription'
              ? 'This changes the courier for the subscription’s pending deliveries.'
              : assigningStop ? 'Choose an active van for this delivery.' : 'Choose a zone and its assigned van.'}</Text>
            {!assigningStop ? (mapData?.zones || []).map(z => (
              <TouchableOpacity
                key={z.id}
                style={[
                  styles.assignZoneItem,
                  assigningZone === z.id && styles.assignZoneItemSelected
                ]}
                accessibilityRole="button"
                accessibilityLabel={z.name}
                accessibilityState={{ selected: assigningZone === z.id }}
                disabled={savingAssignment}
                onPress={() => setAssigningZone(z.id)}
              >
                <Ionicons
                  name={assigningZone === z.id ? 'radio-button-on' : 'radio-button-off'}
                  size={18}
                  color={assigningZone === z.id ? Colors.primary : Colors.textMuted}
                />
                <Text style={[
                  styles.assignZoneItemText,
                  assigningZone === z.id && { fontWeight: '800', color: Colors.primary }
                ]}>
                  {z.name}
                </Text>
              </TouchableOpacity>
            )) : null}

            <Text style={[styles.modalSubtitle, { marginTop: 14 }]}>Available vans</Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {!assignmentDrivers.length ? <Text style={styles.modalSubtitle}>There are no active vans.</Text> : null}
              {assignmentDrivers.map(driver => <StoreButton key={driver.id} icon="car-outline"
                label={`${driver.name} · ${driver.van}`} disabled={savingAssignment || (!assigningStop && !assigningZone) || assigningStop?.driverId === driver.id}
                onPress={() => handleAssign(driver.id)} />)}
            </View>
            <Feedback message={assignmentError} failure />
          </ScrollView>
        </View>
      </Modal>

      {/* =========================================================================
          ADD SHOWCASE HERO CARD MODAL
          ========================================================================= */}
      <Modal
        visible={showAddCardModal}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!savingCard) setShowAddCardModal(false); }}
      >
        <View style={styles.adminModalOverlay}>
          <View style={[styles.adminModalSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.adminModalHeader}>
              <View>
                <Text style={styles.adminModalTitle}>{editingCardId ? 'Edit showcase card' : 'Create showcase card'}</Text>
                <Text style={styles.adminModalSubtitle}>Manage the card displayed on the customer home screen</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close showcase editor"
                onPress={() => setShowAddCardModal(false)}
                disabled={savingCard}
                style={styles.adminModalCloseBtn}
              >
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.adminModalScroll}>
              {/* Presets Quick Pick */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>QUICK PRESET TEMPLATES</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsRow}>
                  {CARD_PRESETS.map(preset => {
                    const isSelected = newCardForm.key === preset.key;
                    return (
                      <TouchableOpacity
                        key={preset.key}
                        onPress={() => setNewCardForm(preset)}
                        style={[styles.presetChip, isSelected && styles.presetChipActive]}
                      >
                        <Text style={[styles.presetChipText, isSelected && styles.presetChipTextActive]}>
                          {preset.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Title */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>CARD TITLE *</Text>
                <TextInput
                  style={styles.formInput}
                  accessibilityLabel="Card title"
                  maxLength={120}
                  value={newCardForm.title}
                  onChangeText={val => setNewCardForm(c => ({ ...c, title: val }))}
                  placeholder="e.g. Wild forest honey"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>

              {/* Subtitle / Detail */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>TAGLINE / SUBTITLE</Text>
                <TextInput
                  style={styles.formInput}
                  value={newCardForm.detail}
                  onChangeText={val => setNewCardForm(c => ({ ...c, detail: val }))}
                  placeholder="e.g. Unfiltered golden apiary nectar"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>

              {/* Badge Tag & Icon */}
              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>BADGE TAG</Text>
                  <TextInput
                    style={styles.formInput}
                    value={newCardForm.tag}
                    onChangeText={val => setNewCardForm(c => ({ ...c, tag: val }))}
                    placeholder="e.g. 100% PURE & RAW"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>TAG ICON</Text>
                  <TextInput
                    style={styles.formInput}
                    value={newCardForm.tagIcon}
                    onChangeText={val => setNewCardForm(c => ({ ...c, tagIcon: val }))}
                    placeholder="sparkles, water, flame, leaf"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              </View>

              {/* Color Theme Selector */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>BACKGROUND COLOR THEME</Text>
                <View style={styles.themePickerRow}>
                  {THEME_OPTIONS.map(theme => {
                    const isSelected = newCardForm.bg === theme.bg;
                    return (
                      <TouchableOpacity
                        key={theme.id}
                        onPress={() => setNewCardForm(c => ({
                          ...c,
                          bg: theme.bg,
                          accent: theme.accent,
                          badgeBg: theme.badgeBg,
                          badgeColor: theme.badgeColor
                        }))}
                        style={[
                          styles.themePill,
                          { backgroundColor: theme.bg },
                          isSelected && styles.themePillActive
                        ]}
                      >
                        <View style={[styles.themePillDot, { backgroundColor: theme.accent }]} />
                        <Text style={styles.themePillText}>{theme.label}</Text>
                        {isSelected && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Price & Unit */}
              <View style={styles.formRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>PRICE (₹)</Text>
                  <TextInput
                    style={styles.formInput}
                    accessibilityLabel="Price"
                    value={String(newCardForm.price ?? '')}
                    onChangeText={val => setNewCardForm(c => ({ ...c, price: val }))}
                    keyboardType="numeric"
                    placeholder="e.g. 320"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={styles.formLabel}>UNIT / PACK SIZE</Text>
                  <TextInput
                    style={styles.formInput}
                    value={newCardForm.unit}
                    onChangeText={val => setNewCardForm(c => ({ ...c, unit: val }))}
                    placeholder="e.g. 300 g Glass Jar"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              </View>

              {/* Description */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>PRODUCT DESCRIPTION</Text>
                <TextInput
                  style={[styles.formInput, styles.formTextArea]}
                  value={newCardForm.description}
                  onChangeText={val => setNewCardForm(c => ({ ...c, description: val }))}
                  multiline
                  numberOfLines={4}
                  placeholder="Detailed artisanal product description..."
                  placeholderTextColor={Colors.textMuted}
                />
              </View>

              <Feedback message={cardError} failure />
              <View style={styles.modalActionsRow}>
                <StoreButton label="Cancel" tone="light" disabled={savingCard} onPress={() => setShowAddCardModal(false)} />
                <StoreButton label={savingCard ? 'Saving…' : editingCardId ? 'Save changes' : 'Save showcase card'}
                  icon="checkmark" disabled={savingCard} onPress={handleSaveHeroCard} />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.canvas,
  },
  workspaceActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  dateLabel: { color: C.muted, fontSize: 13, lineHeight: 18 },
  manifestFilters: { gap: 10, marginBottom: 12 },
  searchField: { minHeight: 44, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: C.field, paddingHorizontal: 11, backgroundColor: C.inset },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: C.ink, fontSize: 14 },
  stopCopy: { flex: 1, minWidth: 0, gap: 3 },
  issueText: { color: C.red, fontSize: 13, lineHeight: 18 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  kpiCard: {
    flex: 1,
    minWidth: 132,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 12,
  },
  kpiLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: C.muted,
  },
  kpiNum: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.primary,
    marginTop: 4,
  },
  kpiNote: {
    fontSize: 13,
    lineHeight: 18,
    color: C.muted,
    fontWeight: '600',
    marginTop: 2,
  },
  // Map Section
  pinRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  pinChip: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12,
    backgroundColor: C.canvas, borderColor: C.line, borderWidth: 1, borderRadius: 10
  },
  mapSectionCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
    marginBottom: 16,
    elevation: 3,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  mapSectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  mapSectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
    marginTop: 2,
  },
  countsPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  countDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  countPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
  },
  filterScroll: {
    marginBottom: 10,
  },
  filterContent: {
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: C.inset,
    borderWidth: 1,
    borderColor: C.line,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  filterChipTextActive: {
    color: Colors.white,
  },
  statusTabsRow: {
    flexDirection: 'row',
    backgroundColor: C.inset,
    borderRadius: 8,
    padding: 3,
    marginBottom: 12,
  },
  statusTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 6,
  },
  statusTabActive: {
    backgroundColor: C.surface,
    elevation: 1,
    shadowColor: Colors.primaryDark,
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  statusTabText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  statusTabTextActive: {
    color: Colors.primary,
    fontWeight: '800',
  },
  // Map Canvas
  mapCanvas: {
    backgroundColor: Colors.primaryDark,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    alignSelf: 'center',
    borderWidth: 1.5,
    borderColor: Colors.goldLine,
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderBottomWidth: 1,
    borderColor: Colors.lightLine,
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRightWidth: 1,
    borderColor: Colors.lightLine,
  },
  roadORR: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: '55%',
    borderBottomWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.goldLine,
  },
  roadHitecMain: {
    position: 'absolute',
    top: 20,
    bottom: 20,
    left: '60%',
    borderRightWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.goldLine,
  },
  roadMumbaiHwy: {
    position: 'absolute',
    top: '75%',
    left: 10,
    right: 20,
    borderBottomWidth: 1.5,
    borderColor: Colors.lightLine,
  },
  geoLabel: {
    position: 'absolute',
    fontSize: 8.5,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: 1.2,
  },
  depotMarker: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 10,
  },
  depotPill: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
  },
  depotPillText: {
    color: Colors.amberLight,
    fontSize: 7.5,
    fontWeight: '900',
  },
  customerMarker: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
    elevation: 4,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  customerMarkerSelected: {
    borderColor: '#FFFFFF',
    borderWidth: 2.5,
    zIndex: 30,
    elevation: 8,
  },
  markerSymbolText: {
    fontSize: 16,
  },
  markerStatusDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FFF',
  },
  mapLegendBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendText: {
    fontSize: 10.5,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  // Customer Drawer
  customerDrawer: {
    backgroundColor: C.inset,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.line,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  drawerName: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  drawerLocality: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.amberDark,
    marginTop: 2,
  },
  drawerAddress: {
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },
  drawerCloseBtn: {
    padding: 4,
  },
  drawerSpecsRow: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  drawerSpecItem: {
    flex: 1,
  },
  drawerSpecLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  drawerSpecValue: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 2,
  },
  drawerSpecHighlight: {
    fontSize: 13,
    fontWeight: '900',
    color: Colors.amberDark,
  },
  drawerSpecSub: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 1,
  },
  drawerStatusBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.amberDark,
    marginTop: 2,
  },
  drawerSpecDivider: {
    width: 1,
    backgroundColor: Colors.surfaceBorder,
    marginHorizontal: 8,
  },
  drawerNotesBox: {
    backgroundColor: C.surface,
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: Colors.amber,
  },
  drawerNotesLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    color: Colors.amberDark,
  },
  drawerNotesText: {
    fontSize: 11,
    color: Colors.primary,
    marginTop: 2,
  },
  drawerActionBtns: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  drawerCallBtn: {
    flex: 1,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  drawerCallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  drawerNavBtn: {
    flex: 1.2,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  drawerNavBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.white,
  },
  noMarkerSelectedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.amberSoft,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
    gap: 8,
  },
  noMarkerSelectedText: {
    fontSize: 11.5,
    color: Colors.amberDark,
    fontWeight: '600',
    flex: 1,
    lineHeight: 16,
  },
  // Zone Section
  zoneSectionCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
    marginBottom: 16,
  },
  zoneHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  assignDriverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.inset,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  assignDriverBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
  },
  zoneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  zoneTile: {
    flex: 1,
    minWidth: '42%',
    backgroundColor: C.inset,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 12,
  },
  zoneTileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  zoneTileName: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primary,
  },
  zoneTileStops: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.amberDark,
  },
  zoneTileVolume: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.primary,
    marginTop: 4,
  },
  zoneTileDriverBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  zoneTileDriver: {
    fontSize: 10.5,
    color: Colors.pastureDark,
    fontWeight: '700',
  },
  // Manifest
  manifestCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
  },
  manifestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  manifestTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  manifestRow: {
    borderTopWidth: 1,
    borderColor: C.line,
    paddingVertical: 16,
    gap: 10,
  },
  manifestColumns: { flexDirection: 'row', gap: 18, padding: 12, backgroundColor: C.inset, borderRadius: 8 },
  columnLabel: { color: C.muted, fontSize: 12, fontWeight: '700' },
  manifestRowWide: { flexDirection: 'row', gap: 18, alignItems: 'flex-start', paddingHorizontal: 12 },
  manifestFooter: { borderTopWidth: 1, borderColor: C.line, paddingTop: 12, gap: 8 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  recipientName: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
  },
  recipientAddress: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  recipientDriver: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.amberDark,
    marginTop: 2,
  },
  itemProduct: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
  },
  blueprintModalContainer: {
    flex: 1,
  },
  bgBlueprintNavy: {
    backgroundColor: Colors.primaryDark,
  },
  bgPrintWhite: {
    backgroundColor: '#FFFFFF',
  },
  blueprintToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  toolbarNavy: {
    backgroundColor: Colors.primary,
    borderColor: Colors.goldLine,
  },
  toolbarWhite: {
    backgroundColor: '#FAFAF9',
    borderColor: '#E5E5E5',
  },
  blueprintCloseBtn: {
    padding: 6,
  },
  blueprintToolTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  blueprintToolSub: {
    fontSize: 10,
    marginTop: 1,
  },
  printActionBtn: {
    backgroundColor: Colors.pasture,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 5,
  },
  printActionBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  blueprintFormatBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: Colors.lightLine,
  },
  fmtPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.lightLine,
  },
  fmtPillActive: {
    backgroundColor: Colors.amberLight,
    borderColor: Colors.amberLight,
  },
  fmtPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.textLightMuted,
  },
  fmtPillTextActive: {
    color: Colors.primaryDark,
  },
  themeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  themeToggleText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  blueprintScroll: {
    flex: 1,
  },
  blueprintScrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  blueprintSheet: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
  },
  sheetBlueprintNavy: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.amberLight,
  },
  sheetPrintWhite: {
    backgroundColor: '#FFFFFF',
    borderColor: '#1C1917',
  },
  archTitleBlock: {
    borderWidth: 1.5,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  archBorderCyan: {
    borderColor: Colors.amberLight,
  },
  archBorderDark: {
    borderColor: '#000000',
  },
  archOrg: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  archMainTitle: {
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  archSubtitle: {
    fontSize: 10,
    marginTop: 2,
  },
  archSpecsCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  archSpecText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  blueprintMapBox: {
    height: 240,
    borderRadius: 8,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1.5,
    marginBottom: 12,
  },
  mapBoxNavy: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.amberLight,
  },
  mapBoxWhite: {
    backgroundColor: '#F8F9FA',
    borderColor: '#000000',
  },
  blueprintCustPin: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    gap: 2,
  },
  custPinNavy: {
    backgroundColor: Colors.primary,
    borderColor: Colors.amberLight,
  },
  custPinWhite: {
    backgroundColor: '#FFFFFF',
    borderColor: '#000000',
  },
  custPinNum: {
    fontSize: 9,
    fontWeight: '900',
  },
  blueprintLegendBox: {
    borderWidth: 1,
    padding: 10,
    borderRadius: 6,
    marginBottom: 12,
  },
  legendNavy: {
    borderColor: Colors.goldLine,
    backgroundColor: Colors.primaryDark,
  },
  legendWhite: {
    borderColor: '#CCC',
    backgroundColor: '#F9FAFB',
  },
  blueprintLegendHeading: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  blueprintLegendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItemText: {
    fontSize: 10,
    fontWeight: '700',
  },
  blueprintTableContainer: {
    marginBottom: 14,
  },
  tableHeading: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1.5,
  },
  thNavy: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.amberLight,
  },
  thWhite: {
    backgroundColor: '#F1F5F9',
    borderColor: '#000000',
  },
  thCell: {
    fontSize: 8.5,
    fontWeight: '900',
    color: Colors.amberLight,
    letterSpacing: 0.6,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  trNavy: {
    borderColor: Colors.goldLine,
  },
  trWhite: {
    borderColor: '#E5E7EB',
  },
  tdCell: {
    fontSize: 10,
  },
  tdBold: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  tdAddress: {
    fontSize: 9,
  },
  signBox: {
    width: 50,
    height: 18,
    borderWidth: 1,
    borderRadius: 3,
  },
  archSignFooter: {
    borderWidth: 1,
    padding: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  signLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  signName: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  // Assign Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.scrim,
    justifyContent: 'flex-end',
  },
  modalCard: {
    flexGrow: 0,
    maxHeight: '85%',
    backgroundColor: C.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalCardContent: { padding: 20 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
    marginTop: 2,
  },
  modalSubtitle: {
    fontSize: 12.5,
    color: Colors.textMuted,
    marginBottom: 10,
  },
  assignZoneItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: C.inset,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 6,
    gap: 8,
  },
  assignZoneItemSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.amberSoft,
  },
  assignZoneItemText: {
    fontSize: 12.5,
    color: Colors.primary,
  },
  showcaseSectionCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
    marginBottom: 16,
    elevation: 3,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  showcaseSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 8,
  },
  showcaseSectionSubtitle: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  addCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.pastureDark,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  addCardBtnText: {
    color: Colors.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  showcaseCardsList: {
    gap: 10,
  },
  emptyCardsBox: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: C.canvas,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    borderStyle: 'dashed',
  },
  emptyCardsText: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  heroAdminCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: C.canvas,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    gap: 12,
  },
  heroAdminCardThumb: {
    width: 60,
    height: 60,
    borderRadius: 10,
    overflow: 'hidden',
  },
  heroAdminCardBody: {
    flex: 1,
    gap: 3,
  },
  heroAdminCardTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adminTagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  adminTagText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  adminCardPrice: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.pastureDark,
  },
  heroAdminCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.primary,
  },
  heroAdminCardDetail: {
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  deleteCardBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.terracottaSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Modal styles
  adminModalOverlay: {
    flex: 1,
    backgroundColor: Colors.scrim,
    justifyContent: 'flex-end',
  },
  adminModalSheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  adminModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  adminModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.primary,
  },
  adminModalSubtitle: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  adminModalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.inset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminModalScroll: {
    padding: 18,
    gap: 14,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: C.canvas,
    borderWidth: 1,
    borderColor: C.line,
  },
  presetChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  presetChipTextActive: {
    color: Colors.white,
    fontWeight: '700',
  },
  formGroup: {
    gap: 6,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  formLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: Colors.textSecondary,
  },
  formInput: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.primary,
    backgroundColor: C.canvas,
  },
  formTextArea: {
    minHeight: 75,
    textAlignVertical: 'top',
  },
  themePickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  themePillActive: {
    borderColor: Colors.white,
    borderWidth: 1.5,
  },
  themePillDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  themePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
});
