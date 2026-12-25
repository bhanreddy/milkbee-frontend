import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import StaffScreen from '../components/StaffScreen';
import AdminWorkspace, { managementSections } from '../components/AdminWorkspace';
import ManagementScreen from '../screens/ManagementScreen';
import SupportInbox from '../screens/SupportInbox';

export default function ManagementRoute() {
  const { section: requested } = useLocalSearchParams();
  const section = requested === 'Inventory' || managementSections.includes(requested) ? requested : 'Customers';
  return <StaffScreen title="Store management" roles={['admin']} path="/management">
    <AdminWorkspace section={section}>
      {section === 'requests' ? <SupportInbox /> : <ManagementScreen key={section} section={section} />}
    </AdminWorkspace>
  </StaffScreen>;
}
