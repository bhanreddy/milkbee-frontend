import { Linking } from 'react-native';
import { Alert } from './alerts';

export function dialNumber(phone) {
  const number = String(phone ?? '').replace(/[\s().-]/g, '');
  return /^\+?[0-9]{7,15}$/.test(number) ? number : '';
}

export function destination(stop) {
  const { lat, lng } = stop?.coordinates || {};
  if (Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180) {
    return lat + ',' + lng;
  }
  return typeof stop?.address === 'string' ? stop.address.trim() : '';
}

export async function callCustomer(phone) {
  const number = dialNumber(phone);
  if (!number) return Alert.alert('Phone unavailable', 'No valid phone number is saved for this stop.');
  try {
    await Linking.openURL('tel:' + number);
  } catch {
    Alert.alert('Could not open the dialer', 'Dial ' + number + ' manually.');
  }
}

export async function openMaps(stop, search = false) {
  const target = destination(stop);
  if (!target) return Alert.alert('Directions unavailable', 'No destination is saved for this stop.');
  try {
    const action = search ? 'search/?api=1&query=' : 'dir/?api=1&destination=';
    await Linking.openURL('https://www.google.com/maps/' + action + encodeURIComponent(target));
  } catch {
    Alert.alert('Could not open Maps', 'Enter this destination in your maps app.\n' + target);
  }
}
