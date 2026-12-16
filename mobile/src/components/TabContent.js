import React from 'react';
import { useIsFocused } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

export function asTab(Screen) {
  return function TabContent() {
    const focused = useIsFocused();
    return <View style={[styles.screen, Platform.OS === 'web' && !focused && styles.hidden]}
      accessibilityElementsHidden={!focused} importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
      <Screen />
    </View>;
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
});
