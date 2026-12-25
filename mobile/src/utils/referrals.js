import { Platform, Share } from 'react-native';
import { API_HOST } from '../api/client';
import { Alert } from './alerts';

export function referralOffer(referral) {
  if (!referral) return '';
  if (!referral.amount) return 'Share your referral link so a friend can discover MilkBee.';
  const coins = referral.amount === 1 ? 'coin' : 'coins';
  const window = referral.days === 1 ? 'on their first qualifying paid delivery'
    : `per qualifying paid delivery, once a day for ${referral.days} days starting with their first`;
  return `Earn ${referral.amount} Gold ${coins} ${window}.`;
}

export async function shareReferral(code, showFeedback) {
  const host = process.env.EXPO_PUBLIC_WEB_URL || (Platform.OS === 'web' ? window.location.origin : API_HOST);
  const link = host.replace(/\/+$/, '') + '/auth?register=true&ref=' + encodeURIComponent(code);
  const message = `Try MilkBee with my referral code ${code}`;
  if (Platform.OS === 'web') {
    // A browser permission prompt may never settle in an embedded web view.
    showFeedback(link);
    if (navigator.share) {
      try {
        await navigator.share({ text: message, url: link });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(link);
        showFeedback('Referral link copied.');
      }
    } catch {
      // Make the link available when the browser restricts clipboard writes.
    }
  } else {
    try {
      await Share.share({ message: `${message} · ${link}` });
    } catch (error) {
      if (error.name !== 'AbortError') Alert.alert('Referral link', link);
    }
  }
}
