import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';
import { HomeColors, useHomeType } from '../theme/homeDesign';
import { deliveryDate } from '../utils/dates';
import { motionRange, useEntrance, useHomeMotion } from '../utils/homeMotion';
import ProductReviews from '../components/ProductReviews';
import ShopFilters, { ShopButton as Button, shopDepartments, shopFilters, shopSorts } from '../components/ShopFilters';
import ShopProductCard from '../components/ShopProductCard';
import { Photo, StoreTabHeader, buyable, deliveryLabel, money } from '../components/Storefront';
import { linesFor, useBasket } from '../context/BasketContext';

const labels = { available: 'Available', limited_stock: 'Limited stock', coming_soon: 'Coming soon', sold_out: 'Sold out' };
const pageSize = 16;
const shopWidth = 1080;

function ActionIcon({ icon, label, onPress, disabled, count, color = HomeColors.forest }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.actionIcon, (disabled || pressed) && styles.pressed]}>
    <Ionicons name={icon} size={21} color={color} />
    {count > 0 ? <Text style={[styles.actionCount, type.strong]}>{count > 99 ? '99+' : count}</Text> : null}
  </Pressable>;
}

function Badge({ status }) {
  const type = useHomeType();
  return <Text style={[styles.badge, type.strong, status === 'available' && styles.available, status === 'sold_out' && styles.sold]}>
    {labels[status] || status}
  </Text>;
}

function ShopFeature({ banner, active, wide, motion, onOpen }) {
  const type = useHomeType();
  const progress = useEntrance(active && motion, 410);
  if (!active) return null;
  const image = banner ? (wide ? banner.desktopImage || banner.mobileImage : banner.mobileImage || banner.desktopImage) : '/assets/milkbee-hero.jpg';
  const hero = <View style={[styles.hero, wide && styles.heroWide]}>
    <View style={[styles.heroCopy, !image && styles.grow]}>
      <Text accessibilityRole="header" style={[styles.heroTitle, wide && styles.heroTitleWide, type.display]}>
        {banner?.title || 'Dairy & pantry essentials'}
      </Text>
      {banner?.subtitle ? <Text style={[styles.heroText, type.body]}>{banner.subtitle}</Text> : null}
      {banner ? <View style={styles.row}>
        <Text style={[styles.heroCta, type.strong]}>{banner.cta || 'Explore'}</Text>
        <Ionicons name="arrow-forward" size={15} color={HomeColors.forest} />
      </View> : null}
    </View>
    {image ? <Photo uri={image} style={[styles.heroImage, wide && styles.heroImageWide]} /> : null}
  </View>;
  return <Animated.View style={{ opacity: motionRange(progress, 0.35, 1), transform: [{ translateY: motionRange(progress, 8, 0) }] }}>
    {banner ? <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => pressed && styles.pressed}>{hero}</Pressable> : hero}
  </Animated.View>;
}

export default function MarketScreen({ cart = false }) {
  const { entry, productId, variant, view, q, category, type, status, sort } = useLocalSearchParams();
  const key = JSON.stringify([entry, productId, variant, view, q, category, type, status, sort]);
  return <MarketContent key={key} productId={productId} initialView={view} initialVariant={variant} cart={cart}
    initialSort={shopSorts.some(([value]) => sort === value) ? sort : 'featured'}
    initialQuery={typeof q === 'string' ? q.slice(0, 100) : ''}
    initialCategory={typeof category === 'string' ? category : ''}
    initialType={['milk', 'pantry'].includes(type) ? type : 'all'}
    initialStatus={shopFilters.some(([key]) => key === status) ? status : 'all'} />;
}

function MarketContent({ productId, initialVariant, initialView, initialQuery, initialCategory, initialType, initialStatus, initialSort, cart }) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const typography = useHomeType();
  const motion = useHomeMotion();
  const frameWidth = Math.min(width - insets.left - insets.right, shopWidth);
  const effectiveWidth = frameWidth / fontScale;
  const wide = effectiveWidth >= 680;
  const columns = effectiveWidth >= 850 ? 4 : effectiveWidth >= 565 ? 3 : effectiveWidth >= 300 ? 2 : 1;
  const padding = wide ? 22 : 13;
  const gridGap = wide ? 14 : 9;
  const cardWidth = Math.max(1, Math.floor((frameWidth - padding * 2 - gridGap * (columns - 1)) / columns));
  const focused = useIsFocused();
  const { profile, coins, isAuthenticated, authStatus, canOrder, refreshUser } = useAuth();
  const { items, count, ready: basketReady, add, change } = useBasket();
  const basketQuantities = useMemo(() => new Map(items.map(item => [item.variantId, item.quantity])), [items]);
  const signedIn = isAuthenticated && authStatus?.mode !== 'demo';
  const [catalog, setCatalog] = useState({ products: [] });
  const [categories, setCategories] = useState([]);
  const [banners, setBanners] = useState([]);
  const [searchPlaceholder, setSearchPlaceholder] = useState('Search the farm shop');
  const [interest, setInterest] = useState([]);
  const [messages, setMessages] = useState([]);
  const [screens, setScreens] = useState(() => cart ? [{ name: 'basket' }]
    : initialView === 'cart' ? [{ name: 'catalog' }, { name: 'basket' }] : [{ name: 'catalog' }]);
  const { name: tab, product: selected, variantId, photo, quantity } = screens.at(-1);
  const hasHistory = screens.length > 1;
  const detailEntrance = useEntrance(tab === 'product' && motion, 320);
  const [filter, setFilter] = useState(initialStatus);
  const [sort, setSort] = useState(initialSort);
  const [category, setCategory] = useState(initialCategory);
  const [type, setType] = useState(initialType);
  const [draftFilters, setDraftFilters] = useState(null);
  const [search, setSearch] = useState(initialQuery);
  const [query, setQuery] = useState(search);
  const [page, setPage] = useState(1);
  const [priced, setPriced] = useState(null);
  const quote = priced?.basket === items ? priced?.result : null;
  const [date, setDate] = useState(() => deliveryDate(1));
  const [redeem, setRedeem] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [restoredPosition, setRestoredPosition] = useState(0);
  const catalogRequest = useRef(null);
  const latestCatalog = useRef(null);
  const quoteRequest = useRef(null);
  const catalogPosition = useRef(0);
  const catalogList = useRef(null);
  const actionPending = useRef(false);
  const pushScreen = (name, details = {}) => {
    if (tab === 'catalog') setRestoredPosition(catalogPosition.current);
    setScreens(current => current.at(-1).name === name ? current : [...current, { name, ...details }]);
  };
  const updateProduct = changes => setScreens(current => [...current.slice(0, -1), { ...current.at(-1), ...changes }]);

  const back = useCallback(() => {
    if (actionPending.current) return true;
    setScreens(current => current.slice(0, -1));
    setError('');
    setNotice('');
    return true;
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android' || !hasHistory) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => focused && back());
    return () => subscription.remove();
  }, [back, focused, hasHistory]);

  const fetchCatalog = useCallback(async (nextPage, reset = false) => {
    if (!reset && catalogRequest.current) return;
    catalogRequest.current?.abort();
    const controller = new AbortController();
    catalogRequest.current = controller;
    const selection = JSON.stringify([category, type, query, filter, sort]);
    const pagination = !reset && latestCatalog.current?.selection === selection ? latestCatalog.current.result.products : [];
    if (latestCatalog.current?.selection !== selection) { setCatalog({ products: [], total: 0 }); setPage(1); }
    setLoading(true);
    setCatalogError('');
    try {
      const result = await api.getMarket({
        view: 'tile', status: filter, sort, type, ...(category && { category }), q: query, page: nextPage, limit: pageSize
      }, controller.signal);
      if (controller.signal.aborted) return;
      const products = new Map(pagination.map(product => [product.id, product]));
      for (const product of result.products) products.set(product.id, product);
      const next = { ...result, products: [...products.values()] };
      latestCatalog.current = { selection, result: next };
      setCatalog(next);
      setPage(nextPage);
    } catch (failure) {
      if (!controller.signal.aborted) setCatalogError(failure.message);
    } finally {
      if (catalogRequest.current === controller) {
        catalogRequest.current = null;
        setLoading(false);
      }
    }
  }, [filter, category, query, sort, type]);

  useEffect(() => {
    if (tab !== 'catalog') return;
    const selection = JSON.stringify([category, type, query, filter, sort]);
    if (latestCatalog.current?.selection !== selection) void fetchCatalog(1, true);
    return () => {
      if (!catalogRequest.current) return;
      catalogRequest.current.abort();
      catalogRequest.current = null;
      latestCatalog.current = null;
    };
  }, [category, fetchCatalog, filter, query, sort, tab, type]);

  const loadCatalog = () => fetchCatalog(1, true);

  useFocusEffect(useCallback(() => {
    let active = true;
    api.getStorefront().then(result => {
      if (!active) return;
      setCategories(result.categories);
      setBanners(result.banners);
      if (result.home?.searchPlaceholder) setSearchPlaceholder(result.home.searchPlaceholder);
    }).catch(() => {});
    return () => { active = false; };
  }, []));

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    api.getMarketInterest().then(result => { if (active) setInterest(result.interests); }).catch(() => { });
    return () => { active = false; };
  }, [signedIn]);

  const run = useCallback(async work => {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (failure) { setError(failure.message); }
    finally { actionPending.current = false; setBusy(false); }
  }, []);

  const openProduct = useCallback(async (id, requestedVariant) => {
    await run(async () => {
      const product = (await api.getMarketProduct(id)).product;
      const pack = product.variants.find(item => item.id === requestedVariant) || product.variants.find(buyable) || product.variants[0];
      setRestoredPosition(catalogPosition.current);
      setScreens(current => {
        const detail = { name: 'product', product, variantId: pack?.id, quantity: 1, photo: 0 };
        return current.at(-1).product?.id === id ? current : [...current, detail];
      });
    });
  }, [run]);

  useEffect(() => {
    if (typeof productId === 'string' && productId) void openProduct(productId, initialVariant);
  }, [productId, initialVariant, openProduct]);

  const refreshQuote = useCallback(async (basket, signal) => {
    if (!basket.length) return;
    const result = await api.quoteMarket(linesFor(basket), signal);
    if (!signal?.aborted) setPriced({ basket, result });
  }, []);

  const openBasket = () => {
    if (!actionPending.current) { setError(''); setNotice(''); router.navigate('/cart'); }
  };

  function browseShop() {
    setReceipt(null);
    if (cart) router.navigate('/shop');
    else setScreens([{ name: 'catalog' }]);
  }

  useEffect(() => {
    if (tab !== 'basket' || !focused || !basketReady || !items.length) return;
    const controller = new AbortController();
    quoteRequest.current = controller;
    api.quoteMarket(linesFor(items), controller.signal).then(result => {
      if (!controller.signal.aborted) setPriced({ basket: items, result });
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => { controller.abort(); quoteRequest.current = null; };
  }, [basketReady, focused, items, tab]);

  function retryQuote() {
    quoteRequest.current?.abort();
    return run(() => refreshQuote(items));
  }

  const variant = selected?.variants.find(item => item.id === variantId);
  const activeInterest = signedIn && interest.some(row => row.productId === selected?.id && row.variantId === (variant?.id || null));
  const status = variant?.status || selected?.status;
  const dailyMilk = selected?.legacyMilk && !selected.variants.length && status !== 'coming_soon';
  const about = [...new Set([selected?.description, selected?.source && 'Sourced from ' + selected.source,
    selected?.attributes, selected?.nutrition].filter(text => text && text !== selected.teaser))];
  const canAlert = selected?.notifyEnabled && ['coming_soon', 'sold_out'].includes(status);
  const discount = redeem ? Math.min(20, coins, quote?.subtotal || 0) : 0;
  const hasAddress = Boolean(profile?.address && profile?.pincode && profile?.phone);

  const addToBasket = useCallback((product, pack, count = 1, { announce = true } = {}) => run(async () => {
    await add(product, pack, count);
    setReceipt(null);
    if (announce) setNotice(`${product.name} added to your cart.`);
  }), [add, run]);

  const addFromCatalog = useCallback((product, pack) => addToBasket(product, pack, 1, { announce: false }), [addToBasket]);

  function handleToggleInterest() {
    if (!signedIn) {
      router.navigate('/auth');
      return;
    }
    return run(async () => {
      const variantKey = variant?.id || null;
      await api.setMarketInterest(selected.id, variantKey, !activeInterest);
      setInterest((await api.getMarketInterest()).interests);
      setNotice(activeInterest ? 'Availability alert removed.' : 'You’re on the list. Check Alerts for updates.');
    });
  }

  function changeDeliveryDate(value) {
    setDate(value);
    setError('');
  }

  const placeOrder = () => run(async () => {
    if (!hasAddress) {
      throw new Error('Save your delivery address, PIN code, and phone number in Account first.');
    }
    if (!quote || quote.issues.length) throw new Error('Review the latest stock and pricing.');
    try {
      const result = await api.bookMarket({
        lines: linesFor(items), date, redeemCoins: redeem,
        expectedSubtotal: quote.subtotal, expectedDiscount: discount
      });
      await change(() => []);
      setPriced(null);
      refreshUser();
      setReceipt(result.order);
    } catch (failure) {
      if (failure.status === 409) {
        setPriced(null);
        await refreshQuote(items).catch(() => {});
      }
      throw failure;
    }
  });

  const adjust = useCallback((id, changeBy) => run(async () => {
    await change(existing => existing.map(row => row.variantId === id
      ? { ...row, quantity: changeBy === 0 ? 0 : Math.max(0, Math.min(999, row.quantity + changeBy)) } : row)
      .filter(row => row.quantity));
  }), [change, run]);

  function resetPosition() {
    catalogPosition.current = 0;
    setRestoredPosition(0);
    catalogList.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function submitSearch() {
    const term = search.trim();
    if (term === query) void loadCatalog();
    else setQuery(term);
    resetPosition();
  }

  function chooseCategory(categoryId, productType = 'all') {
    setCategory(categoryId);
    setType(productType);
    resetPosition();
  }

  function resetCatalog() {
    setSearch('');
    setQuery('');
    setSort('featured');
    setFilter('all');
    chooseCategory('');
  }

  function applyFilters() {
    setSort(draftFilters.sort);
    setFilter(draftFilters.filter);
    chooseCategory(draftFilters.category, draftFilters.category ? 'all' : type);
    setDraftFilters(null);
  }

  function bookMilk(pathname) {
    router.navigate({ pathname, params: { product: selected.id } });
  }

  const filterCount = Number(Boolean(category)) + Number(sort !== 'featured') + Number(filter !== 'all');
  const filtered = Boolean(query || filterCount || type !== 'all');
  const department = shopDepartments.find(([id]) => id === type)?.[1];
  const categoryName = categories.find(item => item.id === category)?.name;
  const resultHeading = query ? `Results for “${query}”` : categoryName || (type === 'all' ? 'All products' : department);
  const banner = tab === 'catalog' && !filtered ? banners[0] : null;
  const heading = { catalog: 'Farm shop', product: 'Product details', basket: 'Your cart', alerts: 'Shop alerts' }[tab];

  function actionBanner() {
    if (banner.destination === 'product') return openProduct(banner.productId);
    chooseCategory(banner.destination === 'category' ? banner.categoryId : '');
    setFilter(banner.destination === 'upcoming' ? 'coming_soon' : 'all');
  }

  const showAlerts = () => signedIn ? run(async () => {
    const data = await api.getMarketInbox();
    setMessages(data.messages);
    pushScreen('alerts');
  }) : router.navigate('/auth');

  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {focused ? <StatusBar style="light" /> : null}
      <StoreTabHeader insets={insets}>
        <View style={[styles.topBar, { paddingHorizontal: padding }]}>
          {hasHistory ? <ActionIcon icon="arrow-back" label="Back" onPress={back} color={Colors.textLight} /> :
            <View style={styles.headerMark}><Ionicons name={tab === 'basket' ? 'bag-handle-outline' : 'storefront-outline'} size={21} color={HomeColors.forest} /></View>}
          <View style={styles.grow}>
            <Text accessibilityRole={tab === 'product' ? undefined : 'header'} style={[styles.headerTitle, typography.display]}>{heading}</Text>
            {tab === 'basket' && count ? <Text style={[styles.headerCount, typography.body]}>{count} {count === 1 ? 'pack' : 'packs'}</Text> : null}
          </View>
          {tab === 'catalog' && authStatus?.mode === 'supabase' ? <ActionIcon icon="notifications-outline" label="Shop alerts"
            disabled={busy} onPress={showAlerts} color={Colors.textLight} /> : null}
          {tab !== 'basket' ? <ActionIcon icon="bag-handle-outline" label={count ? `Cart, ${count} ${count === 1 ? 'pack' : 'packs'}` : 'Cart'}
            count={count} disabled={busy || !basketReady} onPress={openBasket} color={Colors.textLight} /> : null}
        </View>
      </StoreTabHeader>
      {error ? <Text accessibilityRole="alert" style={[styles.feedback, styles.error, typography.body]}>{error}</Text> : null}
      {notice ? <View accessibilityLiveRegion="polite" style={[styles.feedback, styles.notice]}>
        <Ionicons name="checkmark-circle-outline" color={HomeColors.forest} size={19} />
        <Text style={[styles.muted, typography.body, styles.grow]}>{notice}</Text>
        <Button title={tab === 'basket' ? 'Dismiss' : 'View cart'} quiet onPress={tab === 'basket' ? () => setNotice('') : openBasket} />
      </View> : null}
      {tab === 'catalog' ? (<>
        <View style={styles.toolbar}>
          <View style={[styles.toolbarContent, { paddingHorizontal: padding }]}>
            <View style={styles.searchRow}>
              <View style={styles.searchContainer}>
                <TextInput style={[styles.searchInput, typography.body]} value={search} onChangeText={setSearch} maxLength={100}
                  placeholder={searchPlaceholder} placeholderTextColor={HomeColors.muted} accessibilityLabel="Search products"
                  autoCorrect={false} returnKeyType="search" onSubmitEditing={submitSearch} />
                {search ? <ActionIcon icon="close-circle-outline" label="Clear search"
                  onPress={() => { setSearch(''); setQuery(''); resetPosition(); }} /> : null}
                <ActionIcon icon="search" label="Search" onPress={submitSearch} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={filterCount ? `Shop filters, ${filterCount} active` : 'Shop filters'}
                onPress={() => setDraftFilters({ category, filter, sort })}
                style={({ pressed }) => [styles.filterButton, filterCount > 0 && styles.departmentSelected, pressed && styles.pressed]}>
                <Ionicons name="options-outline" size={18} color={HomeColors.ink} />
                {effectiveWidth >= 310 ? <Text style={[styles.filterLabel, typography.strong]}>Filters</Text> : null}
                {filterCount > 0 ? <Text style={[styles.filterCount, typography.strong]}>{filterCount}</Text> : null}
              </Pressable>
            </View>
            <View style={styles.departments}>
              {shopDepartments.map(([id, label]) => {
                const selected = !category && id === type;
                return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
                  onPress={() => chooseCategory('', id)}
                  style={({ pressed }) => [styles.department, selected && styles.departmentSelected, pressed && styles.pressed]}>
                  <Text style={[styles.departmentText, selected ? typography.strong : typography.body]}>{label}</Text>
                </Pressable>;
              })}
            </View>
          </View>
        </View>
        <FlatList ref={catalogList} key={columns} numColumns={columns} contentOffset={{ x: 0, y: restoredPosition }}
          onScroll={event => { catalogPosition.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={32}
          keyboardShouldPersistTaps="handled" data={catalog.products} keyExtractor={item => item.id}
          contentContainerStyle={[styles.content, { paddingHorizontal: padding, gap: gridGap }]}
          columnWrapperStyle={columns > 1 ? { gap: gridGap } : undefined}
          initialNumToRender={4} maxToRenderPerBatch={6}
          refreshing={loading && page === 1} onRefresh={loadCatalog}
          ListHeaderComponent={<View style={styles.catalogHeader}>
            <ShopFeature banner={banner} active={!filtered} wide={wide} motion={motion} onOpen={actionBanner} />
            {catalogError ? <View style={styles.listItem}>
              <Text accessibilityRole="alert" style={[styles.error, typography.body]}>{catalogError}</Text>
              <Button title="Try again" quiet onPress={() => page === 1 ? loadCatalog() : fetchCatalog(page + 1)} />
            </View> : null}
            <View style={styles.resultHeader}>
              <Text accessibilityRole="header" style={[styles.title, styles.grow, typography.display]}>{resultHeading}</Text>
              {!loading && !catalogError ? <Text accessibilityLiveRegion="polite" style={[styles.resultLabel, typography.body]}>
                {catalog.total || 0} {catalog.total === 1 ? 'product' : 'products'}
              </Text> : null}
            </View>
          </View>}
          renderItem={({ item }) => <ShopProductCard product={item} onOpen={openProduct} onAdd={addFromCatalog} onAdjust={adjust}
            cartCount={item.variants.reduce((sum, variant) => sum + (basketQuantities.get(variant.id) || 0), 0)}
            saleBusy={busy || !basketReady} motion={motion} width={cardWidth} />}
          ListEmptyComponent={loading ? <ActivityIndicator color={HomeColors.forest} accessibilityLabel="Loading products" />
            : !catalogError && <View style={styles.empty}>
              <Ionicons name={filtered ? 'search-outline' : 'storefront-outline'} size={30} color={HomeColors.forest} />
              <Text style={[styles.title, typography.display]}>{filtered ? 'No matching products' : 'No products available'}</Text>
              {filtered ? <>
                <Text style={[styles.muted, typography.body]}>Try another search or clear your filters.</Text>
                <Button title="Show all products" quiet onPress={resetCatalog} />
              </> : null}
            </View>}
          ListFooterComponent={page * pageSize < catalog.total ? (
            <Button title={loading ? 'Loading…' : 'Load more products'} quiet disabled={loading}
              onPress={() => fetchCatalog(page + 1)} />
          ) : null} />
      </>) : (
        <ScrollView key={tab} contentContainerStyle={[styles.content, { paddingHorizontal: padding }]} keyboardShouldPersistTaps="handled">
          {tab === 'product' && selected ? (
            <View style={styles.stack}>
              <Animated.View style={[styles.detailLayout, wide && styles.detailLayoutWide, {
                opacity: motionRange(detailEntrance, 0.4, 1),
                transform: [{ translateY: motionRange(detailEntrance, 8, 0) }]
              }]}>
                <View style={[styles.gallery, wide && styles.galleryWide]}>
                  <Photo uri={selected.images[photo] || selected.image} style={styles.detailImage} />
                  {selected.images.length > 1 ? <View style={styles.wrap}>
                    {selected.images.map((url, index) => <Pressable key={index} accessibilityRole="button"
                      accessibilityLabel={`Photo ${index + 1} of ${selected.images.length}`} accessibilityState={{ selected: photo === index }}
                      aria-pressed={photo === index}
                      style={[styles.thumbnail, photo === index && styles.thumbnailSelected]} onPress={() => updateProduct({ photo: index })}>
                      <Photo uri={url} style={StyleSheet.absoluteFill} />
                    </Pressable>)}
                  </View> : null}
                </View>
                <View style={styles.detailSummary}>
                  <View style={styles.wrap}>
                    {selected.categoryName ? <Text style={[styles.eyebrow, typography.strong]}>{selected.categoryName}</Text> : null}
                    {status && !dailyMilk ? <Badge status={status} /> : null}
                  </View>
                  <Text accessibilityRole="header" style={[styles.detailTitle, typography.display]}>{selected.name}</Text>
                  {selected.reviewCount > 0 && selected.reviewAverage != null ? <Text style={[styles.rating, typography.strong]}>
                    ★ {Number(selected.reviewAverage).toFixed(1)} · {selected.reviewCount} {selected.reviewCount === 1 ? 'review' : 'reviews'}
                  </Text> : null}
                  {selected.teaser ? <Text style={[styles.muted, typography.body]}>{selected.teaser}</Text> : null}
                  {selected.launchAt && status === 'coming_soon' ? <Text style={[styles.muted, typography.body]}>
                    Expected {new Date(selected.launchAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </Text> : null}

                  {dailyMilk ? <View style={styles.purchase}>
                    {selected.startingPrice != null ? <Text style={[styles.price, typography.strong]}>
                      {money(selected.startingPrice)} <Text style={[styles.muted, typography.body]}>/ L</Text>
                    </Text> : null}
                    <View style={styles.wrap}>
                      <Button title="Try this milk" icon="water-outline" onPress={() => bookMilk('/one-time')} />
                      <Button title="Milk plans" quiet onPress={() => bookMilk('/plans')} />
                    </View>
                  </View> : null}

                  {selected.variants.length ? <View style={styles.purchase}>
                    <Text accessibilityRole="header" style={[styles.product, typography.display]}>Pack size</Text>
                    <View style={styles.wrap}>
                      {selected.variants.map(item => <Button key={item.id} selected={variantId === item.id} quiet={variantId !== item.id}
                        title={item.label + (item.status === 'sold_out' ? ' · Sold out' : '')}
                        onPress={() => updateProduct({ variantId: item.id, quantity: 1 })} />)}
                    </View>
                    {buyable(variant) ? <>
                      <View style={styles.wrap}>
                        <Text style={[styles.price, typography.strong]}>{money(variant.price)}</Text>
                        {variant.mrp > variant.price ? <Text style={[styles.strike, typography.body]}>{money(variant.mrp)}</Text> : null}
                        {variant.stock != null && variant.status === 'limited_stock' ? <Text style={[styles.muted, typography.body]}>
                          {variant.stock} {variant.stock === 1 ? 'pack' : 'packs'} left
                        </Text> : null}
                      </View>
                      <View style={styles.quantityRow}>
                        <Text style={[styles.product, typography.display]}>Quantity</Text>
                        <View style={styles.stepper}>
                          <Button title="−" label="Decrease quantity" quiet disabled={quantity <= 1}
                            onPress={() => updateProduct({ quantity: quantity - 1 })} />
                          <Text accessibilityLiveRegion="polite" style={[styles.quantity, typography.strong]}>{quantity}</Text>
                          <Button title="+" label="Increase quantity" quiet disabled={quantity >= Math.min(variant.purchaseLimit ?? 999, variant.stock ?? 999)}
                            onPress={() => updateProduct({ quantity: quantity + 1 })} />
                        </View>
                      </View>
                      <Button title={`Add to cart · ${money(variant.price * quantity)}`} label="Add to cart" icon="bag-add-outline"
                        disabled={busy || !basketReady} onPress={() => addToBasket(selected, variant, quantity)} />
                    </> : null}
                  </View> : null}
                  {canAlert || activeInterest ? <Button title={activeInterest ? 'On the list · Opt out' : 'Notify me'} quiet
                    disabled={busy} onPress={handleToggleInterest} /> : null}
                </View>
              </Animated.View>
              {about.length ? <View style={styles.listItem}>
                <Text accessibilityRole="header" style={[styles.title, typography.display]}>About this product</Text>
                {about.map(item => <Text key={item} style={[styles.muted, typography.body]}>{item}</Text>)}
              </View> : null}
              <ProductReviews key={selected.id + ':' + (canOrder ? profile?.id : 'guest')} productId={selected.id}
                owner={canOrder ? profile?.id : null} onSignIn={() => router.navigate('/auth')} />
            </View>
          ) : tab === 'basket' ? (
            <View style={styles.stack}>
              {receipt && !items.length ? (
                <View style={[styles.listItem, styles.confirmed]}>
                  <Ionicons name="checkmark-circle" size={38} color={Colors.primary} />
                  <Text accessibilityRole="header" style={[styles.title, typography.display]}>Booking confirmed</Text>
                  <Text style={[styles.muted, typography.body]}>{deliveryLabel(receipt.date)} · {money(receipt.total)} cash on delivery</Text>
                  <Button title="View deliveries" onPress={() => router.navigate({ pathname: '/deliveries', params: { deliveryDate: receipt.date } })} />
                  <Button title="Continue shopping" quiet onPress={browseShop} />
                </View>
              ) : !items.length ? (
                <View style={styles.empty}>
                  <Ionicons name="bag-handle-outline" size={34} color={Colors.primary} />
                  <Text style={[styles.title, typography.display]}>Your cart is empty</Text>
                  <Button title="Browse the shop" icon="arrow-forward" onPress={browseShop} />
                </View>
              ) : (
                items.map(row => {
                  const item = quote?.items.find(line => line.variantId === row.variantId);
                  const issue = quote?.issues.find(line => line.variantId === row.variantId);
                  return (
                    <View key={row.variantId} style={styles.listItem}>
                      <View style={styles.row}>
                        <Photo uri={row.image} style={styles.cartPhoto} />
                        <View style={styles.grow}>
                          <Text style={[styles.product, typography.display]}>{row.name}</Text>
                          <Text style={[styles.muted, typography.body]}>{row.label}{item ? ' · ' + money(item.price) + ' per pack' : ''}</Text>
                        </View>
                        {item ? <Text style={[styles.product, typography.display]}>{money(item.price * row.quantity)}</Text> : null}
                      </View>
                      {issue ? <Text style={[styles.error, typography.body]}>{issue.message}</Text> : null}
                      <View style={styles.wrap}>
                        <Button title="−" label={'Decrease ' + row.name} quiet disabled={busy || row.quantity <= 1} onPress={() => adjust(row.variantId, -1)} />
                        <Text style={[styles.product, typography.display]}>{row.quantity}</Text>
                        <Button title="+" label={'Increase ' + row.name} quiet disabled={busy || row.quantity >= 999} onPress={() => adjust(row.variantId, 1)} />
                        <Button title="Remove" quiet disabled={busy} onPress={() => adjust(row.variantId, 0)} />
                      </View>
                    </View>
                  );
                })
              )}
              {items.length > 0 && !quote && !busy ? (error
                ? <Button title="Check stock and prices again" quiet onPress={retryQuote} />
                : <ActivityIndicator accessibilityLabel="Checking stock and prices" color={Colors.primary} />
              ) : null}
              {items.length > 0 && quote ? (
                <View style={styles.listItem}>
                  <Text accessibilityRole="header" style={[styles.title, typography.display]}>Delivery & payment</Text>
                  {canOrder ? (
                    <View style={styles.stack}>
                      {hasAddress ? (
                        <View style={styles.address}>
                          <Ionicons name="location-outline" size={20} color={Colors.primary} />
                          <Text style={[styles.muted, typography.body, styles.grow]}>{profile.address + ' · ' + profile.pincode}</Text>
                          <Button title="Edit" label="Edit delivery address" quiet onPress={() => router.navigate('/account')} />
                        </View>
                      ) : (
                        <Button title="Add a delivery address" quiet onPress={() => router.navigate('/account')} />
                      )}
                      <Text style={[styles.product, typography.display]}>Delivery date</Text>
                      <View style={styles.wrap}>
                        {[1, 2, 3].map(offset => {
                          const value = deliveryDate(offset);
                          return <Button key={value} title={offset === 1 ? 'Tomorrow' : deliveryLabel(value)}
                            selected={date === value} quiet={date !== value} onPress={() => changeDeliveryDate(value)} />;
                        })}
                      </View>
                      <TextInput style={[styles.input, typography.body]} value={date} onChangeText={changeDeliveryDate} maxLength={10}
                        accessibilityLabel="Custom delivery date, year month day" placeholder="YYYY-MM-DD" />
                      {coins > 0 ? (
                        <Button title={redeem ? 'Remove Gold Coin discount' : 'Apply Gold Coins'} quiet onPress={() => setRedeem(!redeem)} />
                      ) : null}
                      <View style={styles.totals}>
                        <View style={styles.totalRow}><Text style={[styles.muted, typography.body]}>Subtotal</Text><Text style={[styles.product, typography.display]}>{money(quote.subtotal)}</Text></View>
                        {discount ? <View style={styles.totalRow}><Text style={[styles.muted, typography.body]}>Gold Coin discount</Text><Text style={[styles.product, typography.display]}>−{money(discount)}</Text></View> : null}
                        <View style={styles.totalRow}><Text style={[styles.product, typography.display]}>Due on delivery</Text><Text style={[styles.price, typography.strong]}>{money(quote.subtotal - discount)}</Text></View>
                      </View>
                      <Button title="Place order · Cash on delivery" icon="arrow-forward"
                        disabled={busy || !hasAddress || quote.issues.length > 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)} onPress={placeOrder} />
                    </View>
                  ) : (
                    <View style={styles.stack}>
                      <Text style={[styles.product, typography.display]}>Subtotal {money(quote.subtotal)}</Text>
                      <Button title="Sign in to order" onPress={() => router.navigate('/auth')} />
                    </View>
                  )}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.stack}>
              <Text style={[styles.title, typography.display]}>Availability alerts</Text>
              {messages.length ? (
                messages.map(item => (
                  <View key={item.id} style={styles.listItem}>
                    <Text style={[styles.product, typography.display]}>{item.title}</Text>
                    <View style={styles.row}>
                      {item.canOpen ? (
                        <Button title="View product" quiet onPress={() => openProduct(item.productId, item.variantId)} />
                      ) : null}
                      {!item.readAt ? (
                        <Button
                          title="Mark read"
                          quiet
                          onPress={() => run(async () => {
                            await api.readMarketAlert(item.id);
                            setMessages((await api.getMarketInbox()).messages);
                          })}
                        />
                      ) : null}
                    </View>
                  </View>
                ))
              ) : (
                <Text style={[styles.muted, typography.body]}>Your inbox is empty.</Text>
              )}
              {interest.map(item => (
                <View style={styles.listItem} key={item.productId + (item.variantId || '')}>
                  <Text style={[styles.product, typography.display]}>{item.name}{item.label ? ' · ' + item.label : ''}</Text>
                  <Button
                    title="Opt out"
                    quiet
                    onPress={() => run(async () => {
                      await api.setMarketInterest(item.productId, item.variantId, false);
                      setInterest((await api.getMarketInterest()).interests);
                    })}
                  />
                </View>
              ))}
            </View>
          )}
          {busy ? <ActivityIndicator color={Colors.primary} /> : null}
        </ScrollView>
      )}

      {draftFilters ? <ShopFilters draft={draftFilters} categories={categories} wide={wide} motion={motion}
        onChange={setDraftFilters} onApply={applyFilters} onClose={() => setDraftFilters(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: HomeColors.paper },
  topBar: { width: '100%', maxWidth: shopWidth, alignSelf: 'center', minHeight: 47, paddingBottom: 7,
    flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerMark: { width: 38, height: 38, borderRadius: 11, backgroundColor: HomeColors.sage, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: Colors.textLight, fontSize: 25, lineHeight: 30, letterSpacing: -0.9 },
  headerCount: { color: Colors.textLightMuted, fontSize: 11 },
  actionIcon: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionCount: { position: 'absolute', top: 1, right: 1, minWidth: 18, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: HomeColors.gold, color: HomeColors.onGold, fontSize: 10, lineHeight: 17, textAlign: 'center' },
  toolbar: { borderBottomWidth: 1, borderBottomColor: HomeColors.line },
  toolbarContent: { width: '100%', maxWidth: shopWidth, alignSelf: 'center', gap: 8, paddingTop: 8, paddingBottom: 9 },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: 7 },
  searchContainer: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center',
    backgroundColor: HomeColors.card, borderColor: HomeColors.line, borderWidth: 1, borderRadius: 11 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 14, color: HomeColors.ink, paddingLeft: 11, paddingVertical: 8 },
  filterButton: { minHeight: 44, paddingHorizontal: 9, borderRadius: 11, borderWidth: 1, borderColor: HomeColors.line,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, backgroundColor: HomeColors.card },
  filterLabel: { color: HomeColors.ink, fontSize: 13 },
  filterCount: { minWidth: 18, paddingHorizontal: 3, fontSize: 11, lineHeight: 18, borderRadius: 9,
    color: HomeColors.onForest, backgroundColor: HomeColors.forest, textAlign: 'center' },
  departments: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  department: { minHeight: 44, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
    borderColor: HomeColors.line, borderRadius: 24, backgroundColor: HomeColors.card },
  departmentSelected: { backgroundColor: HomeColors.sage, borderColor: HomeColors.sage },
  departmentText: { color: HomeColors.ink, fontSize: 13 },

  content: { width: '100%', maxWidth: shopWidth, alignSelf: 'center', paddingTop: 13, paddingBottom: 24, gap: 13 },
  catalogHeader: { gap: 11 },
  resultHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  resultLabel: { color: HomeColors.muted, fontSize: 12 },
  hero: { minHeight: 116, flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden', borderRadius: 17, backgroundColor: HomeColors.gold },
  heroWide: { minHeight: 158 },
  heroCopy: { flex: 1, justifyContent: 'center', padding: 14, gap: 5 },
  heroTitle: { color: HomeColors.ink, fontSize: 26, lineHeight: 29, letterSpacing: -0.9 },
  heroTitleWide: { fontSize: 38, lineHeight: 42, letterSpacing: -1.25 },
  heroText: { color: HomeColors.onGold, fontSize: 13, lineHeight: 18 },
  heroCta: { color: HomeColors.forest, fontSize: 13, flexShrink: 1 },
  heroImage: { flex: 0.95, minWidth: 78, alignSelf: 'stretch' },
  heroImageWide: { flex: 1.15 },

  title: { fontSize: 24, color: HomeColors.ink, letterSpacing: -0.8 },
  eyebrow: { fontSize: 12, color: HomeColors.forest },
  detailTitle: { fontSize: 34, color: HomeColors.ink, letterSpacing: -1.15 },
  product: { fontSize: 16, color: HomeColors.ink },
  price: { fontSize: 25, color: HomeColors.forest },
  strike: { fontSize: 13, color: HomeColors.muted, textDecorationLine: 'line-through' },
  muted: { fontSize: 14, color: HomeColors.muted, lineHeight: 20 },
  rating: { fontSize: 13, color: HomeColors.forest },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  stack: { gap: 13 },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  input: { backgroundColor: HomeColors.paper, borderWidth: 1, borderColor: HomeColors.line, borderRadius: 10,
    paddingHorizontal: 11, paddingVertical: 8, minHeight: 44, fontSize: 14, color: HomeColors.ink },
  detailLayout: { gap: 13 },
  detailLayoutWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 19 },
  gallery: { gap: 8, minWidth: 0 },
  galleryWide: { flex: 1.15 },
  detailImage: { aspectRatio: 1.48, maxHeight: 415, width: '100%', borderRadius: 17 },
  thumbnail: { width: 53, height: 48, borderRadius: 8, overflow: 'hidden', borderWidth: 2, borderColor: HomeColors.line },
  thumbnailSelected: { borderColor: HomeColors.forest },
  detailSummary: { flex: 1, minWidth: 0, gap: 10, padding: 13, backgroundColor: HomeColors.card,
    borderRadius: 15, borderWidth: 1, borderColor: HomeColors.line },
  purchase: { gap: 9, borderTopWidth: 1, borderTopColor: HomeColors.line, paddingTop: 10 },
  quantityRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  quantity: { color: HomeColors.ink, fontSize: 16, minWidth: 24, textAlign: 'center' },
  badge: { backgroundColor: HomeColors.gold, color: HomeColors.onGold, fontSize: 12, paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 7, alignSelf: 'flex-start' },
  available: { backgroundColor: HomeColors.sage, color: HomeColors.forest },
  sold: { backgroundColor: Colors.terracottaSoft, color: Colors.terracottaDark },

  feedback: { width: '100%', maxWidth: shopWidth, alignSelf: 'center' },
  error: { padding: 10, color: Colors.terracottaDark, backgroundColor: Colors.terracottaSoft },
  notice: { paddingHorizontal: 12, paddingVertical: 5, gap: 7, flexDirection: 'row', alignItems: 'center', backgroundColor: HomeColors.sage },
  listItem: { padding: 13, borderRadius: 14, backgroundColor: HomeColors.card, borderColor: HomeColors.line, borderWidth: 1, gap: 10 },
  empty: { backgroundColor: HomeColors.card, borderRadius: 16, borderWidth: 1, borderColor: HomeColors.line, alignItems: 'center', gap: 8, padding: 23 },
  confirmed: { backgroundColor: HomeColors.sage, alignItems: 'center' },
  cartPhoto: { width: 58, height: 58, borderRadius: 10 },
  address: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, backgroundColor: HomeColors.sage, padding: 8 },
  totals: { gap: 6, paddingVertical: 9, borderTopWidth: 1, borderTopColor: HomeColors.line },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }
});
