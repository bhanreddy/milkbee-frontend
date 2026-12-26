import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../theme/colors';
import { useBasket } from '../../context/BasketContext';
import { HomeColors, HomeFontsReady, homeFonts } from '../../theme/homeDesign';

const destinations = [
  ['index', 'Home', 'home'],
  ['shop', 'Shop', 'storefront'],
  ['plans', 'Plans', 'calendar'],
  ['deliveries', 'Orders', 'time'],
  ['cart', 'Cart', 'bag-handle']
];

export default function StoreTabs() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { count } = useBasket();
  const [fontsLoaded] = useFonts(homeFonts);
  return (
    <HomeFontsReady.Provider value={fontsLoaded}>
      <Tabs backBehavior="history" screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: Colors.canvas },
        tabBarHideOnKeyboard: true,
        tabBarStyle: [styles.bar, {
          height: 62 + insets.bottom, paddingHorizontal: Math.max(7, (width - 880) / 2)
        }],
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: [styles.label, fontsLoaded && styles.labelFont],
        tabBarItemStyle: styles.item,
        tabBarActiveTintColor: HomeColors.ink,
        tabBarInactiveTintColor: Colors.textLight,
        tabBarActiveBackgroundColor: HomeColors.sage,
      }}>
        {destinations.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarLabel: title,
          tabBarAccessibilityLabel: title,
          tabBarBadge: name === 'cart' && count ? (count > 99 ? '99+' : count) : undefined,
          tabBarIcon: ({ focused, color }) => (
            <View style={styles.marker}>
              <Ionicons name={focused ? icon : icon + '-outline'} size={18} color={color} />
            </View>
          ),
        }} />)}
      </Tabs>
    </HomeFontsReady.Provider>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: Colors.primaryDark, borderTopColor: Colors.goldLine, paddingTop: 5 },
  item: { paddingBottom: 2, borderRadius: 9, overflow: 'hidden', marginHorizontal: 2 },
  label: { fontSize: 11, fontWeight: '600' },
  labelFont: { fontFamily: 'InstrumentSans_500Medium', fontWeight: '400' },
  marker: { width: 38, height: 26, alignItems: 'center', justifyContent: 'center' },
});
