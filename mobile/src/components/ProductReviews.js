import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Alert } from '../utils/alerts';
import { api } from '../api/client';
import { Colors } from '../theme/colors';
import { HomeColors, useHomeType } from '../theme/homeDesign';
import { ShopButton } from './ShopFilters';
import AsyncStorage from '@react-native-async-storage/async-storage';

const emptyDraft = { rating: 0, title: '', body: '' };

function ReviewButton({ label, onPress, disabled, secondary }) {
  return <ShopButton title={label} onPress={onPress} disabled={disabled} quiet={secondary} style={styles.button} />;
}

export default function ProductReviews({ productId, owner, onSignIn }) {
  const type = useHomeType();
  const [feed, setFeed] = useState(null);
  const [feedError, setFeedError] = useState('');
  const [draft, setDraft] = useState(emptyDraft);
  const [saved, setSaved] = useState(false);
  const [ownReady, setOwnReady] = useState(false);
  const [ownError, setOwnError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [ownId, setOwnId] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [reportMessage, setReportMessage] = useState('');
  const [blocked, setBlocked] = useState(null);
  const blockKey = '@milkbee/blocked-reviewers/' + (owner || 'guest');
  const feedVersion = useRef(0);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(blockKey).then(raw => {
      const ids = raw && JSON.parse(raw);
      if (active) setBlocked(Array.isArray(ids) ? ids : []);
    }).catch(() => { if (active) setBlocked([]); });
    return () => { active = false; };
  }, [blockKey]);

  async function saveBlocks(ids) {
    setBusy(true);
    try {
      await AsyncStorage.setItem(blockKey, JSON.stringify(ids));
      setBlocked(ids);
      setReporting(null);
      setReportMessage(ids.length ? 'Reviews by this person are hidden on this device.' : 'Reviewers unblocked.');
    } catch {
      setReportMessage('Unable to save your preference. Try again.');
    } finally { setBusy(false); }
  }

  async function report(review, reason) {
    setBusy(true);
    try {
      await api.reportReview(productId, review.id, reason);
      setReportMessage('Review and author reported to MilkBee.');
      setReporting(null);
    } catch (error) {
      setReportMessage(error.message);
    } finally { setBusy(false); }
  }

  const loadFeed = useCallback(async (page = 1, signal) => {
    const version = ++feedVersion.current;
    try {
      const result = await api.getProductReviews(productId, page, signal);
      if (!signal?.aborted && version === feedVersion.current) {
        setFeed(result);
        setFeedError('');
      }
    } catch (error) {
      if (!signal?.aborted && version === feedVersion.current) setFeedError(error.message);
    }
  }, [productId]);

  const loadOwn = useCallback(async signal => {
    if (!owner) return;
    try {
      const { review } = await api.getOwnProductReview(productId, signal);
      if (!signal?.aborted) {
        setOwnError('');
        setSaved(!!review);
        setOwnId(review?.id || null);
        setDraft(review ? { rating: review.rating, title: review.title, body: review.body } : emptyDraft);
        setOwnReady(true);
      }
    } catch (error) {
      if (!signal?.aborted) setOwnError(error.message);
    }
  }, [owner, productId]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadFeed(1, controller.signal);
        void loadOwn(controller.signal);
      }
    });
    return () => controller.abort();
  }, [loadFeed, loadOwn]);

  async function updateReview(remove = false) {
    if (busy) return;
    setBusy(true);
    setOwnError('');
    setNotice('');
    try {
      if (remove) {
        await api.removeProductReview(productId);
        setOwnId(null);
        setDraft(emptyDraft);
      } else {
        const { review } = await api.saveProductReview(productId, draft);
        setOwnId(review.id);
        setDraft({ rating: review.rating, title: review.title, body: review.body });
      }
      setSaved(!remove);
      setNotice(remove ? 'Review deleted.' : 'Review saved.');
      await loadFeed();
    } catch (error) {
      setOwnError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function confirmRemoval() {
    if (Platform.OS === 'web') {
      if (window.confirm('Delete your review?')) void updateReview(true);
      return;
    }
    Alert.alert('Delete your review?', 'Your rating and review will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void updateReview(true) }
    ]);
  }

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={[styles.heading, type.display]}>Ratings & reviews</Text>
    {reportMessage ? <Text accessibilityLiveRegion="polite" style={[styles.body, type.body]}>{reportMessage}</Text> : null}
    {blocked?.length ? <ReviewButton label={'Unblock all reviewers (' + blocked.length + ')'} secondary disabled={busy}
      onPress={() => saveBlocks([])} /> : null}
    {feedError ? <View style={styles.stack}><Text accessibilityRole="alert" style={[styles.error, type.body]}>{feedError}</Text>
      <ReviewButton label="Reload reviews" onPress={() => loadFeed()} secondary /></View> : !feed
      ? <ActivityIndicator accessibilityLabel="Loading reviews" color={HomeColors.forest} />
      : feed.total ? <>
        <Text style={[styles.score, type.strong]}>{feed.average.toFixed(1)} ★ · {feed.total} {feed.total === 1 ? 'review' : 'reviews'}</Text>
        {blocked && feed.reviews.map(review => blocked.includes(review.reviewerId) ? null : <View key={review.id} style={styles.review}>
          <Text style={[styles.reviewTitle, type.strong]}>{review.rating} ★{review.title ? ' · ' + review.title : ''}</Text>
          <Text style={[styles.body, type.body]}>{review.body}</Text>
          <Text style={[styles.muted, type.body]}>{review.author}{review.verifiedPurchase ? ' · Verified purchase' : ''} · {new Date(review.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text>
          {review.reviewerId && review.id !== ownId && <View style={styles.row}>
            <ReviewButton label={reporting === review.id ? 'Cancel report' : 'Report review or user'} secondary disabled={busy}
              onPress={() => owner ? setReporting(reporting === review.id ? null : review.id) : onSignIn()} />
            <ReviewButton label="Block user" secondary disabled={busy} onPress={() => saveBlocks([...blocked, review.reviewerId])} />
          </View>}
          {reporting === review.id && <View style={styles.row}>
            <Text style={[styles.muted, type.body]}>Choose a reason to send the report</Text>
            {['Spam', 'Abuse', 'Private information', 'Other harmful content'].map(reason =>
              <ReviewButton key={reason} label={reason} secondary disabled={busy} onPress={() => report(review, reason)} />)}
          </View>}
        </View>)}
        {feed.total > feed.limit ? <View style={styles.row}>
          {feed.page > 1 ? <ReviewButton label="Previous" onPress={() => loadFeed(feed.page - 1)} secondary /> : null}
          <Text style={[styles.muted, type.body]}>Page {feed.page} of {Math.ceil(feed.total / feed.limit)}</Text>
          {feed.page * feed.limit < feed.total ? <ReviewButton label="Next" onPress={() => loadFeed(feed.page + 1)} secondary /> : null}
        </View> : null}
      </> : <Text style={[styles.muted, type.body]}>No reviews yet.</Text>}
    <View style={styles.editor}>
      <Text accessibilityRole="header" style={[styles.reviewTitle, type.strong]}>{saved ? 'Edit your review' : 'Write a review'}</Text>
      {!owner ? <ReviewButton label="Sign in to review" onPress={onSignIn} />
        : !ownReady ? ownError ? <ReviewButton label="Reload your review" onPress={() => loadOwn()} secondary />
          : <ActivityIndicator accessibilityLabel="Loading your review" color={HomeColors.forest} />
        : <>
          <View style={styles.row}>
            {[1, 2, 3, 4, 5].map(rating => <Pressable key={rating} accessibilityRole="radio"
              accessibilityState={{ checked: draft.rating === rating, disabled: busy }}
              accessibilityLabel={rating + (rating === 1 ? ' star' : ' stars')} disabled={busy}
              onPress={() => setDraft(current => ({ ...current, rating }))}
              style={[styles.star, rating <= draft.rating && styles.starSelected]}>
              <Text style={styles.starText}>★</Text>
            </Pressable>)}
          </View>
          <TextInput style={[styles.input, type.body]} accessibilityLabel="Review title (optional)" placeholder="Title (optional)"
            placeholderTextColor={HomeColors.muted} value={draft.title} maxLength={80} editable={!busy}
            onChangeText={title => setDraft(current => ({ ...current, title }))} />
          <TextInput style={[styles.input, styles.multiline, type.body]} accessibilityLabel="Your review" placeholder="What did you like or dislike?"
            placeholderTextColor={HomeColors.muted} value={draft.body} maxLength={1200} multiline textAlignVertical="top"
            editable={!busy} onChangeText={body => setDraft(current => ({ ...current, body }))} />
          <Text style={[styles.muted, type.body]}>A review needs at least 10 characters.</Text>
          <Text style={[styles.muted, type.body]}>Your first name and review will be public. Share your experience with this product. No harassment, hate, threats, sexual content, spam, false claims or personal contact details. MilkBee may remove violations.</Text>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} disabled={busy}
            onPress={() => setAgreed(current => !current)} style={styles.agreement}>
            <Text style={[styles.body, type.strong]}>{agreed ? '☑' : '☐'} I agree to the review rules</Text>
          </Pressable>
          <View style={styles.row}>
            <ReviewButton label={saved ? 'Save changes' : 'Post review'} disabled={busy || !agreed || !draft.rating || draft.body.trim().length < 10}
              onPress={() => updateReview()} />
            {saved ? <ReviewButton label="Delete review" disabled={busy} onPress={confirmRemoval} secondary /> : null}
          </View>
        </>}
      {ownError ? <Text accessibilityRole="alert" style={[styles.error, type.body]}>{ownError}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={[styles.muted, type.body]}>{notice}</Text> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: HomeColors.card, borderWidth: 1, borderColor: HomeColors.line, borderRadius: 14, padding: 15, gap: 11 },
  heading: { color: HomeColors.ink, fontSize: 24, letterSpacing: -0.75 },
  stack: { gap: 7 },
  agreement: { minHeight: 44, justifyContent: 'center' },
  score: { color: HomeColors.forest, fontSize: 17 },
  review: { borderTopWidth: 1, borderTopColor: HomeColors.line, paddingTop: 10, gap: 4 },
  reviewTitle: { color: HomeColors.ink, fontSize: 16 },
  body: { color: HomeColors.ink, fontSize: 15, lineHeight: 22 },
  muted: { color: HomeColors.muted, fontSize: 13 },
  editor: { borderRadius: 11, backgroundColor: HomeColors.paper, borderWidth: 1, borderColor: HomeColors.line, padding: 12, gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  input: { backgroundColor: HomeColors.card, borderWidth: 1, borderColor: HomeColors.line, borderRadius: 8,
    padding: 10, color: HomeColors.ink, fontSize: 15 },
  multiline: { minHeight: 90 },
  button: { alignSelf: 'flex-start' },
  star: { width: 44, height: 44, borderRadius: 8, backgroundColor: HomeColors.card, alignItems: 'center', justifyContent: 'center' },
  starSelected: { backgroundColor: HomeColors.gold },
  starText: { fontSize: 21, color: HomeColors.onGold },
  error: { color: Colors.terracottaDark }
});
