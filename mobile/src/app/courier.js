import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import StaffScreen from '../components/StaffScreen';
import AdminWorkspace from '../components/AdminWorkspace';
import CourierScreen from '../screens/CourierScreen';
import { useAuth } from '../context/AuthContext';

export default function CourierRoute() {
  const params = useLocalSearchParams();
  const { profile, authStatus } = useAuth();
  const driver = typeof params.driverId === 'string' ? params.driverId : '';
  const adminView = profile?.role === 'admin' || authStatus?.mode === 'demo';
  const day = adminView && params.day === '1' ? 1 : 0;
  const screen = <CourierScreen key={driver} selectedDriver={driver} initialDay={day} adminView={adminView} />;
  return <StaffScreen title="Courier route" roles={['admin', 'courier']} path="/courier">
    {adminView ? <AdminWorkspace section="courier">{screen}</AdminWorkspace> : screen}
  </StaffScreen>;
}
