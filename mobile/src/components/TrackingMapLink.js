import React from 'react';
import { Linking, Text } from 'react-native';
import { Colors } from '../theme/colors';

export default function TrackingMap({ position }) {
  const url = 'https://www.google.com/maps/search/?api=1&query='
    + encodeURIComponent(`${position.latitude},${position.longitude}`);
  return (
    <Text accessibilityRole="link" style={{ color: Colors.pastureDark, fontWeight: '700' }}
      onPress={() => Linking.openURL(url).catch(() => {})}>
      Open last location in Maps
    </Text>
  );
}
