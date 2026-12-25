import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { API_HOST } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';
import { Alert } from '../utils/alerts';

export default function PrivacyLinks({ includeDeletion = false }) {
  const { authStatus } = useAuth();
  // The website and API deploy independently. Older APIs lack these pages.
  if (Platform.OS === 'web' && !authStatus?.privacyAvailable) return null;
  if (Platform.OS === 'android' && authStatus?.privacyAvailable === false) {
    return <Text style={styles.pending}>Use a test account only. Privacy and account deletion details are not available yet.</Text>;
  }

  function open(path) {
    const url = (API_HOST || (Platform.OS === 'web' ? window.location.origin : '')) + path;
    Linking.openURL(url).catch(() => Alert.alert('Open in your browser', url));
  }
  return <View style={styles.row}>
    <Pressable accessibilityRole="link" onPress={() => open('/privacy')} style={styles.link}>
      <Text style={styles.text}>Privacy policy</Text>
    </Pressable>
    {includeDeletion && <Pressable accessibilityRole="link" onPress={() => open('/delete-account')} style={styles.link}>
      <Text style={[styles.text, styles.delete]}>Delete account</Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  pending: { color: Colors.terracottaDark, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingVertical: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
  link: { minHeight: 48, justifyContent: 'center' },
  text: { color: Colors.primaryLight, fontWeight: '600', textDecorationLine: 'underline' },
  delete: { color: Colors.terracottaDark }
});
