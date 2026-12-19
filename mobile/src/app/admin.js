import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import StaffScreen from '../components/StaffScreen';
import AdminWorkspace, { dispatchSections } from '../components/AdminWorkspace';
import AdminOverview from '../screens/AdminOverview';
import AdminScreen from '../screens/AdminScreen';

export default function AdminRoute() {
  const { section: requested } = useLocalSearchParams();
  const section = dispatchSections.includes(requested) ? requested : 'overview';
  return <StaffScreen title="MilkBee admin" roles={['admin']} path="/admin">
    <AdminWorkspace section={section}>
      {section === 'overview' ? <AdminOverview /> : <AdminScreen key={section} section={section} />}
    </AdminWorkspace>
  </StaffScreen>;
}
