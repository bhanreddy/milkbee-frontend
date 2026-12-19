import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Link } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AdminColors as C, adminDeskBreakpoint, adminDeskWidth } from '../theme/adminDesign';
import { useHomeType } from '../theme/homeDesign';

const buttonColors = {
  primary: [C.white, C.forest, C.forest, '#193D2B'],
  light: [C.ink, C.surface, C.field, C.sage],
  gold: [C.deep, C.gold, C.gold, '#FFD990'],
  ghost: [C.forest, 'transparent', 'transparent', C.sage]
};

// Expo Router's Link merges its own style prop into asChild elements.
export function AdminLinkTarget({ interactionStyle, ...props }) {
  return <Pressable {...props} style={interactionStyle} />;
}

export function AdminButton({ label, icon, endIcon, href, onPress, disabled, tone = 'primary', style, selected, iconOnly, testID }) {
  const type = useHomeType();
  const [ink, backgroundColor, borderColor, hover] = buttonColors[tone];
  const button = <AdminLinkTarget testID={testID} accessibilityRole={href && !disabled ? 'link' : 'button'}
    accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled), selected }} disabled={disabled}
    onPress={onPress} interactionStyle={({ hovered, focused, pressed }) => [
      styles.button, { backgroundColor: hovered || pressed ? hover : backgroundColor, borderColor: focused ? C.ochre : borderColor },
      iconOnly && styles.iconButton, style, disabled && styles.disabled
    ]}>
    {icon ? <Ionicons name={icon} size={17} color={ink} /> : null}
    {iconOnly ? null : <Text style={[styles.buttonLabel, type.strong, { color: ink }]}>{label}</Text>}
    {endIcon ? <Ionicons name={endIcon} size={15} color={ink} /> : null}
  </AdminLinkTarget>;
  return href && !disabled ? <Link href={href} asChild>{button}</Link> : button;
}

export function useAdminLayout() {
  const { width } = useWindowDimensions();
  const desktop = width >= adminDeskBreakpoint;
  return { desktop, contentWidth: desktop ? width - adminDeskWidth : width };
}

export function AdminPage({ title, detail, actions, children, refreshControl, contentStyle, scrollRef }) {
  const { contentWidth } = useAdminLayout();
  const insets = useSafeAreaInsets();
  return <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={[styles.scrollContent,
    contentWidth < 600 && styles.compactPage, { paddingBottom: Math.max(insets.bottom + 24, 36) }, contentStyle]}
    keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
    {title ? <AdminPageHeading title={title} detail={detail} actions={actions} /> : null}
    {children}
  </ScrollView>;
}

export function AdminPageHeading({ title, detail, actions }) {
  const type = useHomeType();
  const { contentWidth } = useAdminLayout();
  return <View style={styles.pageHeading}>
    <View style={styles.headingCopy}>
      <Text accessibilityRole="header" style={[styles.pageTitle, type.display, contentWidth < 600 && styles.compactTitle]}>{title}</Text>
      {detail ? <Text style={[styles.pageDetail, type.body]}>{detail}</Text> : null}
    </View>
    {actions ? <View style={styles.headingActions}>{actions}</View> : null}
  </View>;
}

export function AdminHeading({ title, detail, action, onPress }) {
  const type = useHomeType();
  return <View style={styles.heading}>
    <View style={styles.headingCopy}>
      <Text accessibilityRole="header" style={[styles.headingTitle, type.display]}>{title}</Text>
      {detail ? <Text style={[styles.detail, type.body]}>{detail}</Text> : null}
    </View>
    {action ? <AdminButton label={action} tone="ghost" endIcon="arrow-forward" onPress={onPress} /> : null}
  </View>;
}

const badgeColors = {
  quiet: [C.muted, C.inset], success: [C.forest, C.sage], warning: [C.ochre, C.honey],
  danger: [C.red, C.rose], info: [C.slate, C.blue]
};

export function AdminBadge({ label, tone = 'quiet' }) {
  const type = useHomeType();
  const [color, backgroundColor] = badgeColors[tone];
  return <View style={[styles.badge, { backgroundColor }]}>
    <View style={[styles.dot, { backgroundColor: color }]} />
    <Text style={[styles.badgeText, type.strong, { color }]}>{label}</Text>
  </View>;
}

export function AdminEmpty({ icon, title, detail, children }) {
  const type = useHomeType();
  return <View style={styles.empty}>
    {icon ? <View style={styles.emptyIcon}><Ionicons name={icon} size={23} color={C.forest} /></View> : null}
    <Text accessibilityRole="header" style={[styles.headingTitle, type.display]}>{title}</Text>
    {detail ? <Text style={[styles.emptyDetail, type.body]}>{detail}</Text> : null}
    {children}
  </View>;
}

export function AdminLoading({ label = 'Loading workspace' }) {
  const type = useHomeType();
  return <View style={styles.loading} accessibilityLiveRegion="polite">
    <ActivityIndicator color={C.forest} /><Text style={[styles.detail, type.body]}>{label}…</Text>
  </View>;
}

export function AdminNotice({ message, onRetry }) {
  const type = useHomeType();
  return <View style={styles.notice}>
    <View style={styles.noticeText}>
      <Ionicons name="alert-circle-outline" size={19} color={C.red} />
      <Text accessibilityRole="alert" style={[styles.noticeLabel, type.body]}>{message}</Text>
    </View>
    {onRetry ? <AdminButton label="Retry" tone="light" icon="refresh-outline" onPress={onRetry} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  button: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 8, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  buttonLabel: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  disabled: { opacity: 0.5 },
  iconButton: { width: 44, paddingHorizontal: 0, flexShrink: 0 },
  scroll: { flex: 1 },
  scrollContent: { width: '100%', maxWidth: 1450, alignSelf: 'center', paddingHorizontal: 34, paddingTop: 28, gap: 22 },
  compactPage: { paddingHorizontal: 15, paddingTop: 18, gap: 16 },
  pageHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  headingCopy: { flexShrink: 1, gap: 4 },
  pageTitle: { fontSize: 39, letterSpacing: -1.9, lineHeight: 46, color: C.ink },
  compactTitle: { fontSize: 32, lineHeight: 39, letterSpacing: -1.15 },
  pageDetail: { color: C.muted, fontSize: 15, lineHeight: 22 },
  headingActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  headingTitle: { color: C.ink, fontSize: 21, lineHeight: 26, letterSpacing: -0.45 },
  detail: { color: C.muted, fontSize: 13, lineHeight: 19 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', borderRadius: 20, gap: 6, paddingHorizontal: 9, paddingVertical: 5 },
  badgeText: { fontSize: 12, lineHeight: 16, flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  empty: { alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 28, gap: 10 },
  emptyIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  emptyDetail: { color: C.muted, textAlign: 'center', fontSize: 14, lineHeight: 21, maxWidth: 450 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  notice: { padding: 12, backgroundColor: C.rose, borderRadius: 13, flexDirection: 'row', flexWrap: 'wrap',
    alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  noticeText: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  noticeLabel: { color: C.red, flexShrink: 1, fontSize: 14, lineHeight: 20 }
});
