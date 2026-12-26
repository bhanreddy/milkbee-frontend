import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View
} from 'react-native';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import PrivacyLinks from '../components/PrivacyLinks';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';
import { HomeColors, useHomeType } from '../theme/homeDesign';
import { IconButton, Photo, StoreTabHeader, money } from '../components/Storefront';
import PurityLabModal from '../components/PurityLabModal';
import GoldCoinsModal from '../components/GoldCoinsModal';
import HomeDetailSheet from '../components/HomeDetailSheet';
import { motionRange, useEntrance, useHomeMotion } from '../utils/homeMotion';
import { referralOffer, shareReferral } from '../utils/referrals';

const byLitre = product => product.legacyMilk && !product.variants.length;
const referralSummary = referral => referral?.amount
  ? `${referral.amount} ${referral.amount === 1 ? 'coin' : 'coins'} per qualifying paid delivery`
  : 'Share MilkBee with someone you know';

function HomeButton({ label, icon, onPress, secondary, style }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, style, pressed && styles.pressed]}>
    <Text style={[styles.buttonText, type.strong, secondary && styles.buttonTextSecondary]}>{label}</Text>
    {icon ? <Ionicons name={icon} size={15} color={secondary ? HomeColors.ink : HomeColors.onForest} /> : null}
  </Pressable>;
}

function DeliveryCheck() {
  const type = useHomeType();
  const [pin, setPin] = useState('');
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const pending = useRef(null);

  useEffect(() => () => pending.current?.abort(), []);

  function edit(value) {
    pending.current?.abort();
    setChecking(false);
    setResult(null);
    setPin(value);
  }

  async function check() {
    const code = pin.trim();
    if (!/^[1-9]\d{5}$/.test(code)) {
      setResult({ error: true, message: 'Enter a valid 6-digit PIN code.' });
      return;
    }
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setChecking(true);
    setResult(null);
    try {
      const { serviceable, area } = await api.checkDelivery(code, controller.signal);
      if (!controller.signal.aborted) {
        setResult({ message: serviceable
          ? `We deliver to ${code}${area ? ' (' + area + ')' : ''}.`
          : `We don’t deliver to ${code} yet.` });
      }
    } catch {
      if (!controller.signal.aborted) setResult({ error: true, message: 'Couldn’t check delivery. Please try again.' });
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  return <View style={styles.deliveryCheck}>
    <View style={styles.deliveryRow}>
      <View style={styles.deliveryTitle}>
        <Ionicons name="location-outline" size={20} color={HomeColors.forest} />
        <Text style={[styles.rowTitle, type.display]}>Check delivery</Text>
      </View>
      <View style={styles.deliveryForm}>
        <TextInput accessibilityLabel="Delivery PIN code" placeholder="6-digit PIN code"
          placeholderTextColor={HomeColors.muted} keyboardType="number-pad" returnKeyType="go"
          value={pin} onChangeText={edit} onSubmitEditing={check} style={[styles.pinInput, type.body]} />
        <Pressable accessibilityRole="button" disabled={checking} onPress={check}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, type.strong]}>{checking ? 'Checking…' : 'Check'}</Text>
        </Pressable>
      </View>
    </View>
    {result ? <Text accessibilityLiveRegion="polite" style={[styles.pinResult, type.strong, result.error && styles.error]}>
      {result.message}
    </Text> : null}
  </View>;
}

function HomeRow({ icon, title, detail, dark, gold, compact, onPress, style }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress}
    style={({ pressed }) => [styles.row, compact && styles.compactRow, dark && styles.darkRow, style, pressed && styles.pressed]}>
    <View style={[styles.rowIcon, compact && styles.compactIcon, gold && styles.goldIcon, dark && styles.darkIcon]}>
      <Ionicons name={icon} size={19} color={dark ? HomeColors.onForest : gold ? HomeColors.onGold : HomeColors.ink} />
    </View>
    <View style={styles.rowCopy}>
      <Text style={[styles.rowTitle, type.display, dark && styles.onForest]}>{title}</Text>
      {detail ? <Text style={[styles.rowDetail, type.body, dark && styles.onForest]}>{detail}</Text> : null}
    </View>
    <Ionicons name="arrow-forward" size={16} color={dark ? HomeColors.onForest : HomeColors.ink} />
  </Pressable>;
}

function MilkCard({ product, cardWidth, photoHeight, arrow, type, motion, reveal, index, firstRef, onOpen }) {
  const progress = useEntrance(motion && reveal, 410, (index % 3) * 55);
  const [zoom] = useState(() => new Animated.Value(1));
  const [hovered, setHovered] = useState(false);
  useEffect(() => {
    if (!motion) {
      zoom.setValue(1);
      return;
    }
    const animation = Animated.timing(zoom, { toValue: hovered ? 1.07 : 1, duration: 220, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [hovered, motion, zoom]);
  const price = product.startingPrice == null ? '' : money(product.startingPrice);
  const unit = byLitre(product) ? ' / L' : '';
  return <Animated.View style={{ width: cardWidth, opacity: motionRange(progress, 0.25, 1),
    transform: [{ translateY: motionRange(progress, 15, 0) }] }}>
    <Pressable ref={firstRef} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}
      accessibilityHint={price ? price + unit : undefined} onPress={() => onOpen(product)}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.milkCard, pressed && styles.pressed]}>
      <View style={[styles.milkPhoto, { height: photoHeight }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
          <Photo uri={product.image} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <View style={styles.milkCopy}>
        <Text style={[styles.milkName, type.display, arrow && styles.milkNameWide]}>{product.shortName || product.name}</Text>
        <View style={styles.milkMeta}>
          {price ? <Text style={[styles.milkPrice, type.strong]}>{price}<Text style={[styles.unit, type.body]}>{unit}</Text></Text> : null}
          {arrow ? <Ionicons name="arrow-up-outline" size={13} color={HomeColors.forest} style={styles.upRight} /> : null}
        </View>
      </View>
    </Pressable>
  </Animated.View>;
}

export default function HomeScreen() {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const type = useHomeType();
  const { width, fontScale } = useWindowDimensions();
  const frameWidth = Math.min(width - insets.left - insets.right, 880);
  const effectiveWidth = frameWidth / fontScale;
  const wide = frameWidth >= 630 && fontScale <= 1.3;
  const stacked = effectiveWidth < 270;
  const columns = effectiveWidth >= 310 ? 3 : effectiveWidth >= 215 ? 2 : 1;
  const sideBySide = effectiveWidth >= 360;
  const padding = wide ? 20 : sideBySide ? 14 : 10;
  const gridGap = wide ? 13 : sideBySide ? 8 : 6;
  const cardWidth = Math.max(1, Math.floor((frameWidth - padding * 2 - gridGap * (columns - 1)) / columns));
  const cardPhoto = wide ? 153 : columns === 1 ? 145 : Math.min(138, Math.max(73, Math.round(cardWidth * 0.9)));
  const heroFontSize = wide ? Math.min(61, Math.round(frameWidth * 0.077)) : Math.min(37, Math.max(27, Math.round(effectiveWidth * 0.077)));
  const { profile, coins, canOrder, refreshUser } = useAuth();
  const [store, setStore] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [showCoins, setShowCoins] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [promotionIndex, setPromotionIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [referralFeedback, setReferralFeedback] = useState('');
  const [milkVisible, setMilkVisible] = useState(false);
  const entry = useRef(0);
  const loadSequence = useRef(0);
  const deliveryRequest = useRef(null);
  const scroll = useRef(null);
  const firstMilk = useRef(null);
  const shelf = useRef({ top: null, offset: 0, height: 0, entered: false });
  const motion = useHomeMotion();
  const home = store?.home;
  const heroPhoto = useEntrance(Boolean(home) && motion, 820);
  const heroCopy = useEntrance(Boolean(home) && motion, 435, 55);

  const load = useCallback(async (manual = false) => {
    const id = ++loadSequence.current;
    if (manual) setRefreshing(true);
    try {
      const data = await api.getStorefront(true);
      if (id === loadSequence.current) { setStore(data); setLoadError(''); }
    } catch (error) {
      if (id === loadSequence.current) setLoadError(error.message);
    } finally {
      if (id === loadSequence.current) setRefreshing(false);
    }
  }, []);

  const loadDelivery = useCallback(() => {
    if (!canOrder) return;
    deliveryRequest.current?.abort();
    const controller = new AbortController();
    deliveryRequest.current = controller;
    api.getDeliveries(14, undefined, controller.signal).then(({ schedule }) => {
      if (!controller.signal.aborted) setDelivery({ owner: profile?.id, next: schedule.find(day => day.hasScheduledDelivery) });
    }).catch(() => {});
  }, [canOrder, profile?.id]);

  useFocusEffect(useCallback(() => {
    void load();
    loadDelivery();
    return () => deliveryRequest.current?.abort();
  }, [load, loadDelivery]));

  const openShop = useCallback((params = {}) => {
    router.navigate({ pathname: '/shop', params: { q: '', category: '', type: '', status: '', productId: '', view: '', ...params, entry: String(++entry.current) } });
  }, []);
  const shopMilk = () => openShop({ type: 'milk' });
  const next = canOrder && delivery?.owner === profile?.id ? delivery?.next : null;
  const banners = store?.banners || [];
  const editorials = store?.editorial || [];
  const promotions = banners.length + editorials.length;
  const currentPromotion = Math.min(promotionIndex, Math.max(0, promotions - 1));
  const banner = banners[currentPromotion];
  const editorial = editorials[currentPromotion - banners.length];
  const coinsLabel = home?.coinsLabel || 'Referral coins';

  function revealShelf() {
    const layout = shelf.current;
    if (layout.entered || layout.top === null || layout.top + 55 >= layout.offset + layout.height) return;
    layout.entered = true;
    setMilkVisible(true);
  }

  function openHero() {
    if (home.heroDestination === 'plans') return router.navigate('/plans');
    if (home.heroDestination === 'trial') return router.navigate('/one-time');
    if (home.heroDestination === 'shop') return openShop();
    if (home.heroDestination === 'milk') return shopMilk();
    scroll.current?.scrollTo({ y: Math.max(0, (shelf.current.top || 0) - 8), animated: motion });
    if (Platform.OS === 'web') firstMilk.current?.focus?.({ preventScroll: true });
  }

  function openCoins() {
    if (!canOrder) return router.navigate('/auth');
    void refreshUser().catch(() => {});
    setShowCoins(true);
  }

  function invite() {
    if (!canOrder || !profile?.referralCode) {
      setSheet(null);
      return router.navigate(canOrder ? '/account' : '/auth');
    }
    void shareReferral(profile.referralCode, setReferralFeedback);
  }

  function book(path, product) {
    setSheet(null);
    router.navigate({ pathname: path, params: { product: product.id, selection: `home-${Date.now()}-${++entry.current}` } });
  }

  function openMilk(product) {
    if (!byLitre(product) || (!home.trialVisible && !home.plansVisible)) return openShop({ productId: product.id });
    setSheet({ product });
  }

  function openPromotion() {
    if (banner?.destination === 'product' && banner.productId) return openShop({ productId: banner.productId });
    if (banner?.destination === 'category' && banner.categoryId) return openShop({ category: banner.categoryId });
    if (editorial?.productType === 'milk' && editorial.productId) {
      return router.navigate({ pathname: '/one-time', params: { product: editorial.productId } });
    }
    if (editorial?.productId) {
      const id = editorial.productId;
      return openShop({ productId: ['paneer', 'curd', 'ghee', 'honey'].includes(id) ? 'pantry-' + id : id });
    }
    openShop(banner?.destination === 'upcoming' ? { status: 'coming_soon' } : {});
  }

  const product = sheet?.product;

  return <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
    {focused ? <StatusBar style="light" /> : null}
    <StoreTabHeader insets={insets}>
      <View style={[styles.header, { paddingHorizontal: padding }]}>
        <View style={styles.brand}>
          <Image source={require('../../public/assets/milkbee-logo.png')} style={styles.logo} accessible={false} />
          <Text style={[styles.wordmark, type.display, wide && styles.wordmarkWide]} numberOfLines={1}>MilkBee</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={canOrder ? `${coinsLabel}, ${coins} available` : coinsLabel}
            onPress={openCoins} style={({ pressed }) => [styles.coins, pressed && styles.pressed]}>
            <Ionicons name="medal-outline" size={18} color={HomeColors.onGold} />
            <Text style={[styles.coinsLabel, type.strong]}>{coinsLabel}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={() => router.navigate('/account')}
            style={({ pressed }) => [styles.account, pressed && styles.pressed]}>
            <Ionicons name="person-circle-outline" size={23} color={Colors.textLight} />
          </Pressable>
        </View>
      </View>
    </StoreTabHeader>

    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={32}
      onLayout={event => { shelf.current.height = event.nativeEvent.layout.height; revealShelf(); }}
      onScroll={event => {
        if (shelf.current.entered) return;
        shelf.current.offset = event.nativeEvent.contentOffset.y;
        revealShelf();
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void load(true); loadDelivery(); }} />}
      contentContainerStyle={[styles.content, { paddingHorizontal: padding }]}>
      {loadError ? <View style={styles.retry}>
        <Text accessibilityRole="alert" style={[styles.error, type.body]}>{loadError}</Text>
        <HomeButton label="Try again" secondary onPress={() => load(true)} />
      </View> : null}
      {!home ? !loadError && <ActivityIndicator accessibilityLabel="Loading home" color={HomeColors.forest} /> : <>
        <View style={[styles.hero, wide && styles.heroWide, stacked && styles.heroStack]}>
          <Animated.View style={[styles.heroCopy, wide && styles.heroCopyWide, {
            opacity: motionRange(heroCopy, 0.35, 1), transform: [{ translateY: motionRange(heroCopy, 12, 0) }]
          }]}>
            <Text accessibilityRole="header" style={[styles.heroTitle, type.display, {
              fontSize: heroFontSize, lineHeight: Math.round(heroFontSize * 1.04)
            }]}>{home.heroTitle}</Text>
            {home.heroDetail ? <Text style={[styles.heroDetail, type.body, wide && styles.heroDetailWide]}>{home.heroDetail}</Text> : null}
            <HomeButton label={home.heroAction} icon={home.heroDestination === 'home-milk' ? 'arrow-down' : 'arrow-forward'} onPress={openHero} />
          </Animated.View>
          <View style={[styles.heroPhoto, wide && styles.heroPhotoWide, stacked && styles.heroPhotoStack]}>
            <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: motionRange(heroPhoto, 1.11, 1) }] }]}>
              <Photo uri={home.heroImage} style={StyleSheet.absoluteFill} />
            </Animated.View>
          </View>
        </View>

        <DeliveryCheck />

        {home.referralVisible ? <HomeRow icon="gift-outline" gold title={home.referralTitle} detail={referralSummary(store.referral)}
          onPress={() => { setReferralFeedback(''); setSheet({ referral: true }); }} /> : null}

        <View style={styles.milkSection} onLayout={event => {
          shelf.current.top = event.nativeEvent.layout.y;
          revealShelf();
        }}>
          <View style={styles.milkHeading}>
            <View style={styles.rowCopy}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, type.display, wide && styles.sectionTitleWide]}>{home.milkTitle}</Text>
              {home.milkDetail ? <Text style={[styles.rowDetail, type.body]}>{home.milkDetail}</Text> : null}
            </View>
            {home.milkAction ? <Pressable accessibilityRole="button" onPress={shopMilk} style={styles.textLink}>
              <Text style={[styles.textLinkLabel, type.strong]}>{home.milkAction}</Text>
              <Ionicons name="arrow-forward" size={14} color={HomeColors.forest} />
            </Pressable> : null}
          </View>
          {store.milk.length ? <View style={[styles.milkGrid, { gap: gridGap }]}>
            {store.milk.map((item, index) => <MilkCard key={item.id} product={item} type={type}
              cardWidth={cardWidth} photoHeight={cardPhoto} arrow={sideBySide} onOpen={openMilk}
              index={index} firstRef={index === 0 ? firstMilk : undefined} motion={motion} reveal={milkVisible} />)}
          </View> : <Text style={[styles.rowDetail, type.body]}>No milk varieties available right now.</Text>}
          {home.milkNote ? <Text style={[styles.milkNote, type.body]}>{home.milkNote}</Text> : null}
        </View>

        {home.plansVisible || home.trialVisible ? <View style={[styles.bookings, sideBySide && styles.bookingsRow]}>
          {home.plansVisible ? <HomeRow icon="calendar-outline" title={home.plansTitle} detail={home.plansDetail} dark compact={sideBySide && !wide}
            style={styles.booking}
            onPress={() => router.navigate('/plans')} /> : null}
          {home.trialVisible ? <HomeRow icon="water-outline" title={home.trialTitle} detail={home.trialDetail} compact={sideBySide && !wide}
            style={styles.booking}
            onPress={() => router.navigate('/one-time')} /> : null}
        </View> : null}

        {next || home.reportVisible ? <View style={styles.serviceLinks}>
          {next ? <Pressable accessibilityRole="button"
            onPress={() => router.navigate({ pathname: '/deliveries', params: { deliveryDate: next.date } })} style={styles.serviceLink}>
            <Ionicons name="bicycle-outline" size={19} color={HomeColors.forest} />
            <Text style={[styles.serviceTitle, type.strong]}>{home.deliveryTitle}</Text>
            <Text style={[styles.serviceDetail, type.body]}>
              {next.isToday ? 'Today' : next.isTomorrow ? 'Tomorrow' : `${next.dayName}, ${next.dayNumber} ${next.monthName}`}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={HomeColors.ink} />
          </Pressable> : null}
          {home.reportVisible ? <Pressable accessibilityRole="button" onPress={() => setShowReport(true)} style={styles.serviceLink}>
            <Ionicons name="shield-checkmark-outline" size={18} color={HomeColors.forest} />
            <View style={styles.rowCopy}>
              <Text style={[styles.serviceTitle, type.strong]}>{home.reportTitle}</Text>
              {home.reportDetail ? <Text style={[styles.serviceDetail, type.body]}>{home.reportDetail}</Text> : null}
            </View>
            <Ionicons name="chevron-forward" size={15} color={HomeColors.ink} />
          </Pressable> : null}
        </View> : null}

        {home.promotionsVisible && (banner || editorial) ? <View>
          <Pressable accessibilityRole="button" onPress={openPromotion} style={({ pressed }) => [styles.promotion, pressed && styles.pressed]}>
            <Photo uri={banner?.mobileImage || banner?.desktopImage || editorial?.image} style={styles.promotionPhoto} />
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, type.display]}>{banner?.title || editorial?.title?.replaceAll('\n', ' ')}</Text>
              {banner?.subtitle || editorial?.detail ? <Text style={[styles.rowDetail, type.body]}>{banner?.subtitle || editorial?.detail}</Text> : null}
              <Text style={[styles.textLinkLabel, type.strong]}>{banner?.cta || 'Explore'}</Text>
            </View>
          </Pressable>
          {promotions > 1 ? <View style={styles.promotionActions}>
            <IconButton icon="chevron-back" label="Previous promotion" onPress={() => setPromotionIndex((currentPromotion + promotions - 1) % promotions)} />
            <IconButton icon="chevron-forward" label="Next promotion" onPress={() => setPromotionIndex((currentPromotion + 1) % promotions)} />
          </View> : null}
        </View> : null}
      </>}
      <PrivacyLinks includeDeletion />
    </ScrollView>

    {product ? <HomeDetailSheet title={product.name} detail={product.teaser} photo={product.image}
      price={product.startingPrice == null ? undefined : `${money(product.startingPrice)} per litre`}
      wide={wide} motion={motion} onClose={() => setSheet(null)}>
      <View style={[styles.detailActions, sideBySide && styles.bookingsRow]}>
        {home.trialVisible ? <HomeButton label="Try this milk" onPress={() => book('/one-time', product)} style={styles.booking} /> : null}
        {home.plansVisible ? <HomeButton label="View milk plans" secondary={home.trialVisible} style={styles.booking}
          onPress={() => book('/plans', product)} /> : null}
      </View>
    </HomeDetailSheet> : null}
    {sheet?.referral ? <HomeDetailSheet title={home.referralTitle} detail={referralOffer(store.referral)}
      wide={wide} motion={motion} onClose={() => setSheet(null)}>
      {referralFeedback ? <Text selectable accessibilityLiveRegion="polite" style={[styles.rowDetail, type.body]}>{referralFeedback}</Text> : null}
      <HomeButton label={canOrder ? home.referralAction : 'Sign in to invite friends'} onPress={invite} />
    </HomeDetailSheet> : null}
    {showReport ? <PurityLabModal visible onClose={() => setShowReport(false)} /> : null}
    {showCoins ? <GoldCoinsModal visible onClose={() => setShowCoins(false)} balance={coins} referralCode={profile?.referralCode} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: HomeColors.paper },
  header: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingBottom: 7, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  brand: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  logo: { width: 29, height: 29, borderRadius: 6 },
  wordmark: { flexShrink: 1, color: Colors.textLight, fontSize: 23, letterSpacing: -0.9 },
  wordmarkWide: { fontSize: 27 },
  headerActions: { flexShrink: 1, flexDirection: 'row', gap: 2, alignItems: 'center' },
  coins: { flexShrink: 1, minHeight: 44, paddingHorizontal: 9, paddingVertical: 6,
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 30, backgroundColor: HomeColors.gold },
  coinsLabel: { color: HomeColors.onGold, fontSize: 12, flexShrink: 1 },
  account: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingTop: 8, paddingBottom: 16, gap: 17 },
  deliveryCheck: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: HomeColors.line, backgroundColor: HomeColors.card },
  deliveryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  deliveryTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deliveryForm: { flexDirection: 'row', flexBasis: 250, flexGrow: 1, flexShrink: 1, maxWidth: 360, gap: 8 },
  pinInput: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1,
    borderColor: HomeColors.line, color: HomeColors.ink, fontSize: 16 },
  pinResult: { color: HomeColors.forest, fontSize: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 13, borderRadius: 19, backgroundColor: HomeColors.sage },
  heroWide: { gap: 24, paddingHorizontal: 34, paddingVertical: 24 },
  heroStack: { flexDirection: 'column-reverse', alignItems: 'stretch', gap: 12 },
  heroCopy: { flex: 1.13, minWidth: 0, alignItems: 'flex-start', gap: 8 },
  heroCopyWide: { flex: 1.35, gap: 14 },
  heroTitle: { color: HomeColors.ink, letterSpacing: -1.12, includeFontPadding: false },
  heroDetail: { color: HomeColors.muted, fontSize: 13, lineHeight: 18, maxWidth: 245 },
  heroDetailWide: { fontSize: 15, lineHeight: 21 },
  heroPhoto: { flex: 0.92, height: 199, overflow: 'hidden', borderTopLeftRadius: 85,
    borderTopRightRadius: 85, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  heroPhotoWide: { height: 257, borderTopLeftRadius: 145, borderTopRightRadius: 145 },
  heroPhotoStack: { flex: 0, height: 149 },
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    borderRadius: 9, paddingVertical: 7, paddingHorizontal: 11, borderWidth: 1, borderColor: 'transparent', backgroundColor: HomeColors.forest },
  buttonSecondary: { backgroundColor: HomeColors.card, borderColor: HomeColors.line },
  buttonText: { color: HomeColors.onForest, textAlign: 'center', fontSize: 13, flexShrink: 1 },
  buttonTextSecondary: { color: HomeColors.ink },
  row: { minHeight: 61, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: HomeColors.line, backgroundColor: HomeColors.card, borderRadius: 12 },
  compactRow: { paddingHorizontal: 8, gap: 6 },
  darkRow: { backgroundColor: HomeColors.forest, borderColor: HomeColors.forest },
  rowIcon: { flexShrink: 0, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: HomeColors.sage },
  compactIcon: { width: 29, height: 29 },
  goldIcon: { backgroundColor: HomeColors.gold },
  darkIcon: { backgroundColor: HomeColors.forestAccent },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { color: HomeColors.ink, fontSize: 16, letterSpacing: -0.25 },
  rowDetail: { color: HomeColors.muted, fontSize: 12, lineHeight: 16 },
  onForest: { color: HomeColors.onForest },
  milkSection: { gap: 7 },
  milkHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 27, color: HomeColors.ink, letterSpacing: -0.95 },
  sectionTitleWide: { fontSize: 36, letterSpacing: -1.35 },
  textLink: { flexDirection: 'row', minHeight: 44, alignItems: 'center', maxWidth: '42%', gap: 4 },
  textLinkLabel: { color: HomeColors.forest, fontSize: 12, flexShrink: 1 },
  milkGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  milkCard: { flex: 1, overflow: 'hidden', borderRadius: 11, borderWidth: 1,
    borderColor: HomeColors.line, backgroundColor: HomeColors.card },
  milkPhoto: { overflow: 'hidden', backgroundColor: HomeColors.sage },
  milkCopy: { flex: 1, minHeight: 55, justifyContent: 'space-between', padding: 7, gap: 5 },
  milkName: { color: HomeColors.ink, fontSize: 13 },
  milkNameWide: { fontSize: 15 },
  milkMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 2 },
  milkPrice: { color: HomeColors.forest, fontSize: 14, flexShrink: 1 },
  unit: { color: HomeColors.muted, fontSize: 11 },
  upRight: { transform: [{ rotate: '45deg' }] },
  milkNote: { color: HomeColors.muted, fontSize: 11, lineHeight: 16 },
  bookings: { gap: 8 },
  bookingsRow: { flexDirection: 'row', alignItems: 'stretch' },
  booking: { flex: 1 },
  serviceLinks: { borderTopWidth: 1, borderColor: HomeColors.line },
  serviceLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8 },
  serviceTitle: { flexShrink: 1, color: HomeColors.ink, fontSize: 14 },
  serviceDetail: { flexShrink: 1, color: HomeColors.muted, fontSize: 12 },
  promotion: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: HomeColors.card,
    borderRadius: 12, padding: 9, borderColor: HomeColors.line, borderWidth: 1 },
  promotionPhoto: { width: 91, height: 77, borderRadius: 8 },
  promotionActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 5 },
  detailActions: { gap: 8, paddingTop: 4 },
  retry: { alignItems: 'flex-start', gap: 9, paddingTop: 8 },
  error: { color: HomeColors.error },
  pressed: { opacity: 0.77 }
});
