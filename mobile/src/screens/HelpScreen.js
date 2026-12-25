import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../api/client';
import { ScreenHeader, StoreButton, displayFont } from '../components/Storefront';
import { Colors } from '../theme/colors';

function RequestForm({ page }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  if (!page.form) return null;
  if (!page.acceptsRequests) return page.email ? null : <Text style={s.error}>Requests are unavailable on this server.</Text>;
  const { action, confirm, field } = page.form;

  async function submit() {
    if (sending) return;
    setSending(true);
    setError('');
    try {
      const result = await api.sendHelpRequest(page.slug, { email, message, confirm: checked ? 'yes' : '' });
      if (!result?.reference) throw new Error('No request reference was returned. Please check with support.');
      setReference(result.reference);
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err.message || 'Could not send your request. Please try again.');
    } finally { setSending(false); }
  }
  if (reference) return <View style={s.card} accessibilityLiveRegion="polite">
    <Text accessibilityRole="header" style={s.heading}>Request received</Text>
    <Text style={s.body}>Save this reference to follow up with MilkBee support.</Text>
    <Text selectable style={s.label}>{reference}</Text>
    <Text style={s.body}>An administrator will review your request. This receipt does not confirm deletion or a change to your orders.</Text>
  </View>;
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.heading}>{action}</Text>
    <Text style={s.body}>Use a reachable email. Never include passwords, codes or card details.</Text>
    <Text style={s.label}>Reply email</Text>
    <TextInput style={s.input} accessibilityLabel="Reply email" autoComplete="email" autoCapitalize="none" autoCorrect={false}
      editable={!sending} keyboardType="email-address" maxLength={254} value={email} onChangeText={setEmail} />
    <Text style={s.label}>{field}</Text>
    <TextInput style={[s.input, s.multiline]} accessibilityLabel={field} multiline maxLength={1000}
      editable={!sending} value={message} onChangeText={setMessage} />
    {confirm && <Pressable accessibilityRole="checkbox" accessibilityLabel={confirm} accessibilityState={{ checked }}
      disabled={sending} onPress={() => setChecked(!checked)} style={s.check}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} color={Colors.primaryLight} size={24} />
      <Text style={[s.body, s.flex]}>{confirm}</Text>
    </Pressable>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <StoreButton label={sending ? 'Sending…' : action} disabled={sending} onPress={submit} />
  </View>;
}

export default function HelpScreen({ slug }) {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.getHelpPage(slug, controller.signal).then(result => {
      if (result?.slug !== slug) throw new Error('Unavailable page');
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [slug, retry]);

  return <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScreenHeader title="Help & privacy" subtitle={page?.operator || 'MilkBee'}
      onBack={() => router.canGoBack() ? router.back() : router.replace('/')} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.wrap, { paddingBottom: 32 + insets.bottom }]}>
      {failed ? <View style={s.card}>
        <Text style={s.body}>Could not load this page. Check your connection and try again.</Text>
        <StoreButton label="Try again" onPress={() => { setFailed(false); setRetry(n => n + 1); }} />
      </View> : !page ? <ActivityIndicator accessibilityLabel="Loading page" color={Colors.primaryLight} /> : <>
        <View style={s.hero}>
          <Text accessibilityRole="header" style={s.title}>{page.title}</Text>
          <Text style={s.body}>{page.intro}</Text>
        </View>
        {page.sections.map(([heading, ...paragraphs], index) => <React.Fragment key={heading}>
          <View style={s.section}>
            <Text accessibilityRole="header" style={s.heading}>{heading}</Text>
            {paragraphs.map(p => <Text key={p} selectable style={s.body}>{p}</Text>)}
          </View>
          {index === 0 && <RequestForm page={page} />}
        </React.Fragment>)}
        {page.email && <Link style={s.link} href={'mailto:' + page.email}>{page.email}</Link>}
        {page.links.map(link => <Link style={s.link} key={link.slug} href={'/' + link.slug}>{link.label}  →</Link>)}
      </>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { width: '100%', maxWidth: 740, alignSelf: 'center', padding: 18 },
  hero: { padding: 22, gap: 12, borderRadius: 20, backgroundColor: Colors.surfaceSubtle },
  title: { fontFamily: displayFont, fontWeight: '700', fontSize: 30, color: Colors.primary },
  heading: { fontSize: 20, fontWeight: '700', color: Colors.primary },
  body: { fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  section: { paddingVertical: 22, gap: 10, borderBottomWidth: 1, borderColor: Colors.divider },
  link: { paddingVertical: 15, fontSize: 16, lineHeight: 21, fontWeight: '600', color: Colors.primaryLight, textDecorationLine: 'underline' },
  card: { padding: 16, borderRadius: 18, marginTop: 15, backgroundColor: Colors.pastureSoft, gap: 12 },
  label: { fontWeight: '600', color: Colors.primary, fontSize: 16 },
  input: { backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.pastureLight, borderRadius: 10, fontSize: 16, color: Colors.textPrimary, minHeight: 48, padding: 12 },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
  check: { flexDirection: 'row', gap: 10, paddingVertical: 6, minHeight: 48 },
  error: { color: Colors.terracottaDark, fontSize: 16, lineHeight: 22 }
});
