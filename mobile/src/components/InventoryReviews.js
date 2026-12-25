import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api/client';
import { AdminHeading as SectionHeading, AdminButton as StoreButton } from './AdminUI';
import { Feedback, Input, Pager, styles, useAdminAction } from './ManagementControls';

export default function InventoryReviews({ productId }) {
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const { busy, feedback, run } = useAdminAction();

  async function read(next = page) {
    const data = await api.getAdminReviews(productId, next);
    setPage(next);
    setResult(data);
  }

  return <View style={styles.panel}>
    <SectionHeading title="Product reviews" />
    <Feedback {...feedback} />
    {!result ? <StoreButton label="Read reviews" tone="light" disabled={busy} onPress={() => run(() => read())} />
      : result.reviews.length ? result.reviews.map(review => <View key={review.id} style={styles.record}>
        <Text style={styles.heading}>{review.rating}/5{review.title ? ' · ' + review.title : ''}</Text>
        <Text style={styles.muted}>{review.body}</Text>
        {review.reports > 0 && <Text style={styles.heading}>Reported {review.reports} × · {review.reasons.join(', ')}</Text>}
        {selected === review.id ? <>
          <Input label="Moderation reason" value={reason} onChangeText={setReason} maxLength={240} readOnly={busy} />
          <View style={styles.actions}>
            <StoreButton label="Keep review" tone="light" disabled={busy} onPress={() => setSelected(null)} />
            <StoreButton label="Confirm removal" disabled={busy || !reason.trim()} onPress={() => run(async () => {
              await api.moderateAdminReview(productId, review.id, reason);
              setSelected(null);
              await read();
              return 'Review removed.';
            })} />
          </View>
        </> : <StoreButton label="Remove review" tone="light" disabled={busy} onPress={() => { setSelected(review.id); setReason(''); }} />}
      </View>) : <Text style={styles.muted}>No reviews on this page.</Text>}
    <Pager page={page} hasMore={result?.hasMore} disabled={busy} onChange={next => run(() => read(next))} />
  </View>;
}

