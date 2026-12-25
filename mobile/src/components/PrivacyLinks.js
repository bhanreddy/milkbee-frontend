import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';

export default function PrivacyLinks({ includeDeletion = false }) {
  const { authStatus } = useAuth();
  return <View>
    {authStatus?.privacyComplete === false && <Text style={styles.pending}>
      Internal testing only. Use test details while the privacy policy is being finalized.
    </Text>}
    <View style={styles.row}>
      <Link href="/privacy" style={styles.link}>Privacy policy</Link>
      <Link href="/terms" style={styles.link}>Terms of use</Link>
      <Link href="/support" style={styles.link}>Contact support</Link>
      {includeDeletion && <>
        <Link href="/delete-data" style={styles.link}>Delete specific data</Link>
        <Link href="/delete-account" style={[styles.link, styles.delete]}>Delete account</Link>
      </>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  pending: { color: Colors.terracottaDark, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingTop: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20 },
  link: { lineHeight: 20, paddingVertical: 14, color: Colors.primaryLight, fontWeight: '600', textDecorationLine: 'underline' },
  delete: { color: Colors.terracottaDark }
});
