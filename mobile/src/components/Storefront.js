import React, { memo } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_HOST } from '../api/client';
import { Colors } from '../theme/colors';
import { useBasket } from '../context/BasketContext';

export const displayFont = Platform.select({ ios: 'Georgia', web: 'Georgia, serif', android: 'serif' });
export const money = value => '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const buyable = variant => variant && ['available', 'limited_stock'].includes(variant.status);
export const deliveryLabel = date => new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata'
});

const photos = {
  '/assets/milk-a2-cow.jpg': require('../../public/assets/milk-a2-cow.jpg'),
  '/assets/milk-buffalo.jpg': require('../../public/assets/milk-buffalo.jpg'),
  '/assets/milk-classic-cow.jpg': require('../../public/assets/milk-classic-cow.jpg'),
  '/assets/market-paneer.jpg': require('../../public/assets/market-paneer.jpg'),
  '/assets/market-curd.jpg': require('../../public/assets/market-curd.jpg'),
  '/assets/market-ghee.jpg': require('../../public/assets/market-ghee.jpg'),
  '/assets/market-honey.jpg': require('../../public/assets/market-honey.jpg'),
  '/assets/market-harvest.jpg': require('../../public/assets/market-harvest.jpg'),
  '/assets/milkbee-hero.jpg': require('../../public/assets/milkbee-hero.jpg'),
  '/assets/morning-milk.jpg': require('../../public/assets/morning-milk.jpg'),
};

export function photoSource(uri) {
  return typeof uri === 'number' ? uri : photos[uri] ?? (uri ? { uri: uri.startsWith('/') ? API_HOST + uri : uri } : null);
}

export const Photo = memo(function Photo({ uri, style }) {
  const source = photoSource(uri);
  return <View pointerEvents="none" style={[styles.photoFrame, style]}>
    {source ? <Image source={source} style={styles.photo} resizeMode="cover" accessible={false} accessibilityIgnoresInvertColors />
      : <Ionicons name="leaf-outline" size={28} color={Colors.pastureLight} />}
  </View>;
});

export function IconButton({ icon, label, onPress, disabled, badge, onDark }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, onDark && styles.headerIcon, disabled && styles.disabled, pressed && styles.pressed]}>
    <Ionicons name={icon} size={22} color={onDark ? Colors.amberLight : Colors.primary} />
    {badge ? <View style={styles.counter}><Text style={styles.counterText}>{badge > 99 ? '99+' : badge}</Text></View> : null}
  </Pressable>;
}

export function BasketButton({ onPress, disabled }) {
  const { count, ready } = useBasket();
  return <IconButton onDark icon="bag-handle-outline" label={count ? `Cart, ${count} ${count === 1 ? 'pack' : 'packs'}` : 'Cart'} badge={count} disabled={disabled || !ready} onPress={onPress} />;
}

export function StoreButton({ label, icon, tone = 'primary', onPress, disabled, style }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, tone === 'light' && styles.lightButton, tone === 'gold' && styles.goldButton, style, disabled && styles.disabled, pressed && styles.pressed]}>
    <Text style={[styles.buttonText, tone !== 'primary' && styles.darkText]}>{label}</Text>
    {icon ? <Ionicons name={icon} size={16} color={tone === 'primary' ? Colors.white : Colors.primaryDark} /> : null}
  </Pressable>;
}

export function SectionHeading({ title, detail, action, onPress }) {
  return <View style={styles.sectionHeading}>
    <View style={styles.sectionCopy}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
    {action ? <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onPress} style={styles.sectionAction}>
      <Text style={styles.sectionLink}>{action}</Text><Ionicons name="arrow-forward" size={15} color={Colors.primary} />
    </Pressable> : null}
  </View>;
}

export function StoreTabHeader({ children, insets, topGap = 7 }) {
  return <View style={[styles.headerFrame, {
    marginLeft: -insets.left, marginRight: -insets.right,
    paddingLeft: insets.left, paddingRight: insets.right, paddingTop: insets.top + topGap
  }]}>{children}</View>;
}

export function ScreenHeader({ title, subtitle, icon, onBack, action, children }) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 355;
  return <View testID="screen-header" style={[styles.headerFrame, { paddingTop: insets.top }]}>
    <View style={styles.header}>
      {onBack ? <IconButton onDark icon="arrow-back" label="Back" onPress={onBack} />
        : <View style={styles.headerIcon}>{icon ? <Ionicons name={icon} color={Colors.amberLight} size={23} />
          : <Image source={require('../../public/assets/milkbee-logo.png')} style={styles.brandImage} accessible={false} />}</View>}
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" numberOfLines={fontScale <= 1.15 ? 1 : undefined}
          style={[styles.headerTitle, compact && styles.headerTitleCompact]}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={styles.headerSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
    {children ? <View style={styles.headerTools}>{children}</View> : null}
  </View>;
}

const styles = StyleSheet.create({
  photoFrame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceSubtle },
  // Bundled images have an intrinsic size on Android. Let the frame size the row.
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  brandImage: { width: 34, height: 34, borderRadius: 8 },
  iconButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.surfaceBorder, backgroundColor: Colors.surface },
  counter: { position: 'absolute', top: -3, right: -3, minWidth: 19, height: 19, paddingHorizontal: 3, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.amberLight, borderColor: Colors.white, borderWidth: 1 },
  counterText: { fontSize: 10, fontWeight: '900', color: Colors.primaryDark },
  button: { gap: 7, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 44, backgroundColor: Colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 13, fontWeight: '800', color: Colors.white, flexShrink: 1 },
  lightButton: { backgroundColor: Colors.selection, borderColor: Colors.amberBorder, borderWidth: 1 },
  goldButton: { backgroundColor: Colors.amberLight },
  darkText: { color: Colors.primaryDark },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.76 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionCopy: { flexShrink: 1, gap: 3 },
  sectionTitle: { fontFamily: displayFont, fontSize: 25, fontWeight: '700', color: Colors.textPrimary, letterSpacing: -0.75 },
  sectionDetail: { fontSize: 13, color: Colors.textSecondary },
  sectionAction: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 44 },
  sectionLink: { color: Colors.primary, fontWeight: '800', fontSize: 12 },
  headerFrame: { backgroundColor: Colors.primaryDark, borderBottomWidth: 1, borderBottomColor: Colors.goldLine },
  header: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: 920, alignSelf: 'center' },
  headerTools: { width: '100%', maxWidth: 920, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 11 },
  headerIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.goldWash, borderWidth: 1, borderColor: Colors.goldLine },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  headerTitle: { color: Colors.textLight, fontFamily: displayFont, fontSize: 24, letterSpacing: -0.55, fontWeight: '700' },
  headerTitleCompact: { fontSize: 21 },
  headerSubtitle: { color: Colors.textLightMuted, fontSize: 12, lineHeight: 17 },
});
