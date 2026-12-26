import React, { useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import FormInput, { fieldSurface } from './FormInput';
import { StatusBar } from 'expo-status-bar';
import { Link, router } from 'expo-router';
import { useFonts } from 'expo-font';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../context/AuthContext';
import { AdminColors as C, adminDeskWidth } from '../theme/adminDesign';
import { HomeFontsReady, homeFonts, useHomeType } from '../theme/homeDesign';
import { AdminButton, AdminLinkTarget, useAdminLayout } from './AdminUI';

const groups = [
  ['Operations', [
    ['overview', 'Overview', 'grid-outline', '/admin'],
    ['fleet', 'Live fleet', 'radio-outline', '/admin?section=fleet'],
    ['manifest', 'Manifest', 'clipboard-outline', '/admin?section=manifest'],
    ['zones', 'Delivery zones', 'map-outline', '/admin?section=zones'],
    ['courier', 'Courier routes', 'navigate-outline', '/courier']
  ]],
  ['Commerce', [
    ['Inventory', 'Inventory', 'cube-outline', '/inventory'],
    ['Customers', 'Customers', 'people-outline', '/management'],
    ['requests', 'Support requests', 'mail-open-outline', '/management?section=requests'],
    ['storefront', 'Showcase', 'images-outline', '/admin?section=storefront'],
    ['Lab reports', 'Lab reports', 'flask-outline', '/management?section=Lab%20reports']
  ]],
  ['Settings', [
    ['home', 'Home screen', 'home-outline', '/management?section=home'],
    ['slots', 'Delivery windows', 'time-outline', '/management?section=slots'],
    ['plans', 'Milk plans', 'repeat-outline', '/management?section=plans'],
    ['pricing', 'Checkout discounts', 'pricetag-outline', '/management?section=pricing'],
    ['referral', 'Referral coins', 'gift-outline', '/management?section=referral'],
    ['password', 'Password', 'lock-closed-outline', '/management?section=password']
  ]]
];

const pages = Object.fromEntries(groups.flatMap(([group, items]) => items.map(([id, title, , href]) => [id, { group, title, href }])));
export const dispatchSections = ['overview', 'fleet', 'manifest', 'zones', 'storefront'];
export const managementSections = ['Customers', 'requests', 'Lab reports', 'home', 'slots', 'plans', 'pricing', 'referral', 'password'];

function Brand({ onPress }) {
  const type = useHomeType();
  return <Link href="/admin" asChild>
    <AdminLinkTarget accessibilityRole="link" accessibilityLabel="MilkBee overview" onPress={onPress}
      interactionStyle={({ focused, hovered }) => [styles.brand, (focused || hovered) && styles.navHover]}>
      <Image source={require('../../assets/milkbee-icon.png')} style={styles.brandIcon} accessible={false} />
      <View>
        <Text style={[styles.brandName, type.display]}>MilkBee</Text>
        <Text style={[styles.brandDescription, type.body]}>Admin workspace</Text>
      </View>
    </AdminLinkTarget>
  </Link>;
}

function Sidebar({ section, onClose }) {
  const type = useHomeType();
  const insets = useSafeAreaInsets();
  const { authStatus } = useAuth();
  return <View style={[styles.sidebar, { width: onClose ? '100%' : adminDeskWidth, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={styles.brandRow}>
      <Brand onPress={onClose} />
      {onClose ? <Pressable accessibilityRole="button" accessibilityLabel="Close navigation" onPress={onClose} style={styles.close}>
        <Ionicons name="close" size={23} color={C.white} />
      </Pressable> : null}
    </View>
    <ScrollView style={styles.navigation} contentContainerStyle={styles.navContent}>
      {groups.map(([group, items]) => <View key={group} style={styles.navGroup}>
        <Text style={[styles.navLabel, type.strong]}>{group}</Text>
        {items.map(([id, title, icon, href]) => {
          const active = section === id;
          return <Link href={href} asChild key={id}>
            <AdminLinkTarget accessibilityRole="link" accessibilityLabel={title} accessibilityState={{ selected: active }} onPress={onClose}
              interactionStyle={({ focused, hovered, pressed }) => [styles.navItem, active && styles.navActive,
                !active && (hovered || pressed || focused) && styles.navHover, focused && styles.navFocus]}>
              <Ionicons name={icon} size={17} color={active ? C.gold : C.sidebarMuted} />
              <Text style={[styles.navText, type.body, active && styles.activeText]}>{title}</Text>
              {active ? <View style={styles.activeDot} /> : null}
            </AdminLinkTarget>
          </Link>;
        })}
      </View>)}
    </ScrollView>
    <View style={styles.sidebarFooter}>
      <View style={[styles.connectionDot, authStatus?.mode === 'demo' && styles.demoDot]} />
      <Text style={[styles.connectionText, type.body]}>{authStatus?.mode === 'demo' ? 'Demo workspace' : 'Connected store'}</Text>
    </View>
  </View>;
}

function WorkspaceSearch({ onClose }) {
  const type = useHomeType();
  const [query, setQuery] = useState('');
  const input = useRef(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = groups.flatMap(([group, items]) => items
    .filter(([, title]) => terms.every(term => `${group} ${title}`.toLowerCase().includes(term)))
    .map(item => [group, ...item]));

  return <Modal visible transparent animationType="fade" onRequestClose={onClose} onShow={() => input.current?.focus()}>
    <View style={styles.searchOverlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss page search" />
      <View style={styles.searchDialog} accessibilityViewIsModal>
        <View style={styles.searchHeader}>
          <Text accessibilityRole="header" style={[styles.searchTitle, type.display]}>Find a page</Text>
          <AdminButton label="Close page search" icon="close" iconOnly tone="ghost" onPress={onClose} />
        </View>
        <View style={styles.searchField}>
          <Ionicons name="search-outline" size={19} color={C.muted} />
          <FormInput embedded ref={input} accessibilityLabel="Search admin pages" placeholder="Search admin pages"
            style={[styles.searchInput, type.body]} value={query}
            onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" maxLength={100} />
        </View>
        <ScrollView style={styles.searchResults} keyboardShouldPersistTaps="handled">
          {results.length ? results.map(([group, id, title, icon, href]) => <Link key={id} href={href} asChild>
            <AdminLinkTarget accessibilityRole="link" onPress={onClose} interactionStyle={({ hovered, focused, pressed }) =>
              [styles.searchResult, (hovered || focused || pressed) && styles.accountHover, focused && styles.searchFocus]}>
              <View style={styles.resultIcon}><Ionicons name={icon} size={18} color={C.forest} /></View>
              <View style={styles.resultCopy}>
                <Text style={[styles.crumb, type.strong]}>{title}</Text>
                <Text style={[styles.breadcrumbGroup, type.body]}>{group}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.muted} />
            </AdminLinkTarget>
          </Link>) : <Text accessibilityLiveRegion="polite" style={[styles.searchEmpty, type.body]}>No pages match your search.</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

function Workspace({ section, children }) {
  const type = useHomeType();
  const { desktop, contentWidth } = useAdminLayout();
  const insets = useSafeAreaInsets();
  const { profile, authStatus } = useAuth();
  const [showNavigation, setShowNavigation] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const { title, group } = pages[section] || pages.overview;
  const name = authStatus?.mode === 'demo' ? 'Demo admin' : profile?.name || 'Administrator';
  const compact = contentWidth < 560;
  return <View style={[styles.frame, { paddingLeft: insets.left, paddingRight: insets.right }]}>
    <StatusBar style="dark" />
    {desktop ? <Sidebar section={section} /> : null}
    <View style={styles.main}>
      <View style={[styles.topbar, compact && styles.compactBar, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topLeft}>
          {desktop ? <Text style={[styles.breadcrumbGroup, type.body]}>{group}</Text>
            : <AdminButton label="Open navigation" tone="light" icon="menu-outline" iconOnly onPress={() => setShowNavigation(true)} />}
          {desktop ? <Ionicons name="chevron-forward" color={C.muted} size={13} /> : null}
          <Text numberOfLines={1} style={[styles.crumb, type.strong]}>{title}</Text>
        </View>
        <View style={styles.topRight}>
          <AdminButton label="Find a page" tone="light" icon="search-outline" iconOnly={compact} onPress={() => setShowSearch(true)} />
          <AdminButton label="View storefront" href="/" tone="light" icon="open-outline" iconOnly={compact} />
          <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={() => router.navigate('/account')}
            style={({ focused, hovered, pressed }) => [styles.account, (focused || hovered || pressed) && styles.accountHover]}>
            <View style={styles.avatar}><Text style={[styles.initial, type.strong]}>{name.trim().charAt(0).toUpperCase()}</Text></View>
            {compact ? null : <View style={styles.accountCopy}>
              <Text numberOfLines={1} style={[styles.accountName, type.strong]}>{name}</Text>
              <Text style={[styles.accountRole, type.body]}>Administrator</Text>
            </View>}
          </Pressable>
        </View>
      </View>
      {children}
    </View>
    {showSearch && <WorkspaceSearch onClose={() => setShowSearch(false)} />}
    {!desktop && showNavigation ? <Modal visible transparent animationType="fade" onRequestClose={() => setShowNavigation(false)}>
      <View style={styles.drawer}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowNavigation(false)}
          accessibilityRole="button" accessibilityLabel="Dismiss navigation" />
        <View accessibilityViewIsModal style={styles.drawerPanel}>
          <Sidebar section={section} onClose={() => setShowNavigation(false)} />
        </View>
      </View>
    </Modal> : null}
  </View>;
}

export default function AdminWorkspace({ section, children }) {
  const [loaded] = useFonts(homeFonts);
  return <HomeFontsReady.Provider value={loaded}><Workspace section={section}>{children}</Workspace></HomeFontsReady.Provider>;
}

const styles = StyleSheet.create({
  frame: { flex: 1, flexDirection: 'row', backgroundColor: C.canvas },
  main: { flex: 1, minWidth: 0 },
  sidebar: { flexShrink: 0, alignSelf: 'stretch', backgroundColor: C.sidebar },
  brandRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, paddingTop: 18, paddingBottom: 14, borderBottomWidth: 1, borderColor: C.sidebarLine },
  brand: { flex: 1, minWidth: 0, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  brandIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.white },
  brandName: { color: C.white, fontSize: 23, lineHeight: 25, letterSpacing: -0.65 },
  brandDescription: { color: C.sidebarMuted, fontSize: 11, lineHeight: 16 },
  navigation: { flex: 1 },
  navContent: { paddingHorizontal: 12, paddingTop: 16, paddingBottom: 16, gap: 18 },
  navGroup: { gap: 3 },
  navLabel: { color: C.sidebarMuted, fontSize: 10, lineHeight: 15, letterSpacing: 1.35, textTransform: 'uppercase',
    paddingLeft: 11, marginBottom: 4 },
  navItem: { flexDirection: 'row', alignItems: 'center', minHeight: 38, paddingVertical: 7, paddingHorizontal: 10, borderWidth: 1,
    borderColor: 'transparent', borderRadius: 9, gap: 10 },
  navActive: { borderColor: '#52604A', backgroundColor: '#2B4638' },
  navHover: { backgroundColor: '#223D30' },
  navFocus: { borderColor: C.gold },
  navText: { color: '#E0E9E0', fontSize: 13, lineHeight: 19, flex: 1 },
  activeText: { color: '#FFDA91' },
  activeDot: { backgroundColor: C.gold, width: 6, height: 6, borderRadius: 3 },
  sidebarFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: C.sidebarLine,
    marginHorizontal: 12, paddingHorizontal: 9, paddingVertical: 13 },
  connectionDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#A5D3A8' },
  demoDot: { backgroundColor: C.gold },
  connectionText: { color: '#DAE5DA', fontSize: 12, lineHeight: 17 },
  topbar: { minHeight: 65, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.surface,
    paddingHorizontal: 34, paddingBottom: 8, alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row', gap: 10 },
  compactBar: { minHeight: 57, paddingHorizontal: 15 },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  breadcrumbGroup: { color: C.muted, fontSize: 13 },
  crumb: { color: C.ink, fontSize: 14, flexShrink: 1 },
  account: { minHeight: 42, padding: 4, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountHover: { backgroundColor: C.inset },
  accountCopy: { maxWidth: 130, paddingRight: 3 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  initial: { color: C.forest, fontSize: 15 },
  accountName: { color: C.ink, fontSize: 12, lineHeight: 16 },
  accountRole: { color: C.muted, fontSize: 11, lineHeight: 15 },
  searchOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(10,30,21,0.58)' },
  searchDialog: { width: '100%', maxWidth: 500, maxHeight: '85%', padding: 16, gap: 10,
    borderWidth: 1, borderColor: C.line, borderRadius: 17, backgroundColor: C.surface },
  searchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchTitle: { fontSize: 24, color: C.ink },
  searchField: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11,
    ...fieldSurface, borderRadius: 10 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 15 },
  searchResults: { flexGrow: 0, flexShrink: 1 },
  searchResult: { minHeight: 53, flexDirection: 'row', alignItems: 'center', padding: 7, gap: 10,
    borderWidth: 1, borderColor: 'transparent', borderRadius: 8 },
  resultIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sage },
  resultCopy: { flex: 1, minWidth: 0, gap: 1 },
  searchFocus: { borderColor: C.forest },
  searchEmpty: { padding: 12, color: C.muted },
  drawer: { flex: 1, backgroundColor: 'rgba(10,30,21,0.58)' },
  drawerPanel: { width: adminDeskWidth + 32, maxWidth: '90%', flex: 1, backgroundColor: C.sidebar },
  close: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' }
});
