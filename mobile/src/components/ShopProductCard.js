import React, { memo, useEffect, useId, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HomeColors, useHomeType } from '../theme/homeDesign';
import { motionRange, useEntrance } from '../utils/homeMotion';
import { Photo, buyable, money } from './Storefront';

const stockLabels = { limited_stock: 'Limited stock', sold_out: 'Sold out', coming_soon: 'Coming soon' };

export default memo(function ShopProductCard({ product, cartCount, onOpen, onAdd, onAdjust, saleBusy, motion, width }) {
  const type = useHomeType();
  const cardId = useId();
  const [scale] = useState(() => new Animated.Value(1));
  const [pendingAdjustment, setPendingAdjustment] = useState(0);
  const addButton = useRef(null);
  const decreaseButton = useRef(null);
  const restoreAddFocus = useRef(false);
  const compact = width < 155;
  const variants = product.variants || [];
  const availablePack = variants.find(buyable);
  const pack = availablePack || variants[0];
  const dailyMilk = product.legacyMilk && !pack;
  const quickAdd = variants.length === 1 && !!availablePack;
  const inCart = quickAdd && cartCount > 0;
  const stepperEntrance = useEntrance(motion && inCart, 180);
  const adjusting = pendingAdjustment !== 0;
  const busy = saleBusy || adjusting;
  // Keep the active web controls focused while the cart is updating.
  const locked = busy && (Platform.OS !== 'web' || !adjusting);
  const atLimit = cartCount >= 999;
  const price = product.startingPrice ?? pack?.price;
  const comparePrice = variants.length === 1 && price != null && pack.mrp > price ? pack.mrp : null;
  const fromPrice = variants.length > 1 && product.startingPrice != null;
  const packLabel = variants.length > 1 ? `${variants.length} pack sizes` : pack?.label || product.categoryName;
  const stock = stockLabels[product.status];
  const cartLabel = !inCart && cartCount > 0 ? `${cartCount} in cart` : '';
  const detailsLabel = dailyMilk && !['coming_soon', 'sold_out'].includes(product.status) ? 'View milk'
    : variants.length > 1 && availablePack ? 'Choose pack' : 'View details';
  const detailsHint = [stock, packLabel, price != null && `${fromPrice ? 'From ' : ''}${money(price)}${dailyMilk ? ' per litre' : ''}`, cartLabel]
    .filter(Boolean).join(', ');
  const describedBy = [
    stock && `${cardId}-stock`, packLabel && `${cardId}-pack`,
    price != null && `${cardId}-price`, cartLabel && `${cardId}-cart`
  ].filter(Boolean).join(' ');

  useEffect(() => {
    if (!motion) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [motion, scale]);

  useEffect(() => {
    if (busy || !restoreAddFocus.current) return;
    restoreAddFocus.current = false;
    if (!inCart && document.activeElement === document.body) addButton.current?.focus();
  }, [busy, inCart]);

  function zoom(toValue) {
    if (!motion) return;
    Animated.timing(scale, { toValue, duration: 240, useNativeDriver: Platform.OS !== 'web' }).start();
  }

  async function changeQuantity(delta) {
    if (busy || (delta > 0 && atLimit)) return;
    if (delta < 0 && cartCount === 1 && Platform.OS === 'web') {
      restoreAddFocus.current = document.activeElement === decreaseButton.current;
    }
    setPendingAdjustment(delta);
    try {
      if (delta > 0) await onAdd(product, availablePack);
      else await onAdjust(availablePack.id, delta);
    } finally {
      setPendingAdjustment(0);
    }
  }

  const detailsProps = {
    accessibilityRole: 'button',
    accessibilityLabel: `View ${product.name}`,
    accessibilityHint: detailsHint || undefined,
    'aria-describedby': Platform.OS === 'web' && describedBy ? describedBy : undefined,
    onPress: () => onOpen(product.id),
    onHoverIn: () => zoom(1.06),
    onHoverOut: () => zoom(1),
    onPressIn: () => zoom(1.035),
    onPressOut: () => zoom(1)
  };

  const content = <>
    <View style={[styles.image, compact && styles.imageCompact]}>
      <Animated.View style={[StyleSheet.absoluteFillObject, { transform: [{ scale }] }]}>
        <Photo uri={product.image} style={StyleSheet.absoluteFillObject} />
      </Animated.View>
      {stock || cartLabel ? <View pointerEvents="none" style={styles.badges}>
        {stock ? <Text nativeID={`${cardId}-stock`} style={[styles.badge, type.strong, product.status === 'sold_out' && styles.soldOut]}>{stock}</Text> : null}
        {cartLabel ? <View style={styles.cartBadge}>
          <Ionicons name="bag-check-outline" size={13} color={HomeColors.onForest} />
          <Text nativeID={`${cardId}-cart`} style={[styles.cartBadgeText, type.strong]}>{cartLabel}</Text>
        </View> : null}
      </View> : null}
    </View>
    <View style={[styles.identity, compact && styles.identityCompact]}>
      <Text style={[styles.name, compact && styles.nameCompact, type.display]} numberOfLines={3}>{product.name}</Text>
      {packLabel ? <Text nativeID={`${cardId}-pack`} style={[styles.meta, type.body]} numberOfLines={2}>{packLabel}</Text> : null}
      {product.reviewCount > 0 && product.reviewAverage != null ? <View style={styles.rating}>
        <Ionicons name="star" size={12} color={HomeColors.onGold} />
        <Text style={[styles.ratingText, type.strong]}>
          {Number(product.reviewAverage).toFixed(1)} <Text style={type.body}>({product.reviewCount})</Text>
        </Text>
      </View> : null}
    </View>
  </>;

  const priceLine = price != null ? <View style={styles.priceRow}>
    <Text nativeID={`${cardId}-price`} style={[styles.price, type.display]}>
      {fromPrice ? <Text style={[styles.unit, type.body]}>From </Text> : null}
      {money(price)}
      {dailyMilk ? <Text style={[styles.unit, type.body]}> / L</Text> : null}
    </Text>
    {comparePrice != null ? <Text style={[styles.mrp, type.body]}>{money(comparePrice)}</Text> : null}
  </View> : null;

  if (!quickAdd) return <Pressable {...detailsProps}
    style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}>
    {content}
    <View style={[styles.purchase, compact && styles.purchaseCompact]}>
      {priceLine}
      <View style={[styles.action, styles.detailsAction]}>
        <Text style={[styles.detailsText, type.strong]}>{detailsLabel}</Text>
        <Ionicons name="arrow-forward" size={16} color={HomeColors.forest} />
      </View>
    </View>
  </Pressable>;

  return <View style={[styles.card, { width }]}>
    <Pressable {...detailsProps} style={({ pressed }) => [styles.details, pressed && styles.pressed]}>
      {content}
    </Pressable>
    <View style={[styles.purchase, compact && styles.purchaseCompact]}>
      {priceLine}
      <View style={styles.controls}>
        {inCart ? <Animated.View style={[styles.stepper, {
          opacity: motionRange(stepperEntrance, 0.55, 1),
          transform: [{ translateX: motionRange(stepperEntrance, 4, 0) }]
        }]}>
          <Pressable ref={decreaseButton} accessibilityRole="button"
            accessibilityLabel={cartCount === 1 ? `Remove ${product.name} from cart` : `Decrease quantity of ${product.name}`}
            accessibilityState={{ busy: pendingAdjustment === -1, disabled: busy }} aria-busy={pendingAdjustment === -1 || undefined}
            disabled={locked} onPress={() => changeQuantity(-1)}
            style={({ pressed }) => [styles.action, styles.stepButton, styles.decrease, (pressed || adjusting) && styles.pressed]}>
            {pendingAdjustment === -1 ? <ActivityIndicator size="small" color={HomeColors.forest} /> :
              <Ionicons name={cartCount === 1 ? 'trash-outline' : 'remove'} size={17} color={HomeColors.forest} />}
          </Pressable>
          <Text accessibilityLiveRegion="polite" accessibilityLabel={`${cartCount} in cart`}
            style={[styles.quantity, type.strong]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{cartCount}</Text>
        </Animated.View> : null}
        <Pressable ref={addButton} accessibilityRole="button"
          accessibilityLabel={inCart ? `Increase quantity of ${product.name}` : `Add ${product.name} to cart`}
          accessibilityState={{ busy: pendingAdjustment === 1, disabled: busy || atLimit }} aria-busy={pendingAdjustment === 1 || undefined}
          disabled={locked || atLimit} onPress={() => changeQuantity(1)}
          style={({ pressed }) => [styles.action, styles.addAction, inCart ? styles.stepButton : styles.fill,
            (pressed || adjusting || atLimit) && styles.pressed]}>
          {pendingAdjustment === 1 ? <ActivityIndicator size="small" color={HomeColors.onForest} /> :
            <Ionicons name={inCart ? 'add' : 'bag-add-outline'} size={18} color={HomeColors.onForest} />}
          {inCart ? null : <Text style={[styles.addText, type.strong]}>{pendingAdjustment === 1 ? 'Adding…' : 'Add to cart'}</Text>}
        </Pressable>
      </View>
    </View>
  </View>;
});

const styles = StyleSheet.create({
  card: { minWidth: 0, borderWidth: 1, borderColor: HomeColors.line, borderRadius: 18, backgroundColor: HomeColors.card },
  details: { flex: 1, borderTopLeftRadius: 17, borderTopRightRadius: 17 },
  image: { position: 'relative', aspectRatio: 1.23, overflow: 'hidden', borderTopLeftRadius: 17,
    borderTopRightRadius: 17, backgroundColor: HomeColors.sage },
  imageCompact: { aspectRatio: 1.32 },
  badges: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, borderRadius: 12,
    color: HomeColors.onGold, backgroundColor: HomeColors.gold, maxWidth: '100%' },
  soldOut: { color: HomeColors.ink, backgroundColor: HomeColors.paper },
  cartBadge: { flexDirection: 'row', flexShrink: 1, alignItems: 'center', gap: 4, borderRadius: 12,
    paddingHorizontal: 8, paddingVertical: 4, backgroundColor: HomeColors.forest },
  cartBadgeText: { flexShrink: 1, color: HomeColors.onForest, fontSize: 11 },
  identity: { flex: 1, paddingHorizontal: 11, paddingVertical: 10, gap: 4 },
  identityCompact: { paddingHorizontal: 9, paddingVertical: 8, gap: 3 },
  name: { color: HomeColors.ink, fontSize: 18, lineHeight: 21, letterSpacing: -0.4 },
  nameCompact: { fontSize: 16.5, lineHeight: 19 },
  meta: { color: HomeColors.muted, fontSize: 13, lineHeight: 17 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: HomeColors.forest, fontSize: 12, flexShrink: 1 },
  purchase: { padding: 8, gap: 7, backgroundColor: '#EFF3E9', borderTopWidth: 1, borderColor: HomeColors.line,
    borderBottomLeftRadius: 17, borderBottomRightRadius: 17 },
  purchaseCompact: { padding: 6, gap: 6 },
  priceRow: { minHeight: 28, paddingHorizontal: 3, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 5 },
  price: { color: HomeColors.forest, fontSize: 24, letterSpacing: -0.65, flexShrink: 1 },
  unit: { color: HomeColors.muted, fontSize: 12, letterSpacing: 0 },
  mrp: { color: HomeColors.muted, fontSize: 13, textDecorationLine: 'line-through', flexShrink: 1 },
  controls: { flexDirection: 'row', alignItems: 'stretch' },
  fill: { flex: 1 },
  action: { minHeight: 44, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 7,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, borderWidth: 1 },
  addAction: { backgroundColor: HomeColors.forest, borderColor: HomeColors.forest },
  detailsAction: { backgroundColor: HomeColors.card, borderColor: HomeColors.line },
  stepper: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  stepButton: { width: 44, paddingHorizontal: 0 },
  decrease: { backgroundColor: HomeColors.card, borderColor: HomeColors.line },
  quantity: { flex: 1, color: HomeColors.forest, fontSize: 17, fontVariant: ['tabular-nums'], textAlign: 'center' },
  addText: { color: HomeColors.onForest, fontSize: 13, flexShrink: 1, textAlign: 'center' },
  detailsText: { color: HomeColors.forest, fontSize: 13, flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.76 }
});
