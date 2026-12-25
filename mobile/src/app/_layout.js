import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import FamilyShopping from '../components/FamilyShopping';
import { AuthProvider } from '../context/AuthContext';
import { BasketProvider } from '../context/BasketContext';
import { Colors } from '../theme/colors';

export default function RootLayout() {
  return <FamilyShopping><AuthProvider>
    <BasketProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.canvas } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="one-time" options={{ title: 'Trial' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
      </Stack>
    </BasketProvider>
  </AuthProvider></FamilyShopping>;
}
