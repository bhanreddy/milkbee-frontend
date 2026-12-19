import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../context/AuthContext';
import { AdminColors as C } from '../theme/adminDesign';
import { AdminButton, AdminEmpty, AdminLoading } from './AdminUI';

export function backToAccount() {
  if (router.canGoBack()) router.back();
  else router.replace('/account');
}

export function staffDestination(value) {
  if (typeof value !== 'string') return null;
  const [path] = value.split('?');
  return ['/admin', '/management', '/inventory', '/courier'].includes(path) ? value : null;
}

export default function StaffScreen({ title, roles, path, children }) {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { loading, profile, isAuthenticated, authStatus } = useAuth();
  if (!loading && (authStatus?.mode === 'demo' || (isAuthenticated && roles.includes(profile?.role)))) return children;

  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => typeof value === 'string')).toString();
  const next = query ? path + '?' + query : path;
  return <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
    <StatusBar style="dark" />
    <View style={styles.content}>
      {loading ? <AdminLoading label="Checking staff access" /> : <AdminEmpty icon="lock-closed-outline" title={title}
        detail={isAuthenticated ? 'This workspace requires a staff account with the appropriate role.' : 'Sign in with your staff account to continue.'}>
        <AdminButton label={isAuthenticated ? 'Go to account' : 'Staff sign in'}
          href={isAuthenticated ? '/account' : { pathname: '/auth', params: { next } }} />
        {!isAuthenticated ? <AdminButton label="View storefront" href="/" tone="ghost" /> : null}
      </AdminEmpty>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas, justifyContent: 'center', paddingHorizontal: 16 },
  content: { width: '100%', maxWidth: 460, alignSelf: 'center' },
});
