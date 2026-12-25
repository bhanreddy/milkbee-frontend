import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AdminButton, AdminEmpty, AdminLoading, AdminNotice, AdminPage } from '../components/AdminUI';
import { api } from '../api/client';
import { Colors } from '../theme/colors';
import { Alert } from '../utils/alerts';

const titles = { 'delete-account': 'Account deletion', 'delete-data': 'Data deletion', support: 'Support' };

export default function SupportInbox() {
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  function loadPage(nextOffset) {
    setError('');
    setData(null);
    setOffset(nextOffset);
    setRevision(value => value + 1);
  }
  const reload = () => loadPage(offset);
  useEffect(() => {
    const controller = new AbortController();
    api.getSupportRequests(offset, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message || 'Unable to load requests.');
    });
    return () => controller.abort();
  }, [offset, revision]);

  function close(id) {
    Alert.alert('Remove completed request?', 'This permanently removes only the inbox message. It leaves the account and its data unchanged. Confirm you have handled the request and replied first.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove request', style: 'destructive', onPress: async () => {
        setSaving(true);
        try {
          await api.closeSupportRequest(id);
          if (offset && data.requests.length === 1) loadPage(offset - 20);
          else reload();
        } catch (err) { Alert.alert('Could not remove request', err.message); }
        finally { setSaving(false); }
      } }
    ]);
  }

  return <AdminPage title="Support requests" detail="Oldest first. Anyone can submit a message. Verify ownership through the registered contact before disclosing, changing or deleting data."
    actions={<AdminButton label="Refresh" icon="refresh" disabled={saving} onPress={reload} />}>
    {error ? <AdminNotice message={error} onRetry={reload} /> : !data ? <AdminLoading label="Loading requests" /> : <>
      {!data.requests.length && <AdminEmpty icon="mail-open-outline" title="No pending requests" detail="Support and deletion requests from the app and website will appear here." />}
      {data.requests.map(item => <View key={item.id} style={styles.card}>
        <Text style={styles.title}>{titles[item.kind]}</Text>
        <Text selectable style={styles.meta}>{new Date(item.createdAt).toLocaleString()} · {item.id}</Text>
        <Text selectable style={styles.text}>{item.email}</Text>
        {!!item.message && <Text selectable style={styles.text}>{item.message}</Text>}
        <AdminButton tone="light" label="Remove completed request" disabled={saving} onPress={() => close(item.id)} />
      </View>)}
      <View style={styles.row}>
        {!!offset && <AdminButton tone="light" label="Previous" disabled={saving} onPress={() => loadPage(offset - 20)} />}
        {data.more && <AdminButton label="Next" disabled={saving} onPress={() => loadPage(offset + 20)} />}
      </View>
    </>}
  </AdminPage>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { backgroundColor: Colors.white, borderRadius: 16, borderWidth: 1, borderColor: Colors.divider, gap: 12, padding: 16 },
  title: { color: Colors.primary, fontSize: 19, fontWeight: '700' },
  meta: { color: Colors.textSecondary, lineHeight: 21 },
  text: { color: Colors.textPrimary, fontSize: 16, lineHeight: 23 }
});
