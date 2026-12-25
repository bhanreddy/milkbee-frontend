import React from 'react';
import { Text } from 'react-native';
import { openMaps } from '../utils/deliveryLinks';
import { Colors } from '../theme/colors';

export default function TrackingMap({ position }) {
  const coordinates = { lat: position.latitude, lng: position.longitude };
  return (
    <Text accessibilityRole="link" style={{ color: Colors.pastureDark, fontWeight: '700' }}
      onPress={() => openMaps({ coordinates }, true)}>
      Open last location in Maps
    </Text>
  );
}
