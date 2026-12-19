import React from 'react';
import StaffScreen from '../components/StaffScreen';
import AdminWorkspace from '../components/AdminWorkspace';
import ManagementScreen from '../screens/ManagementScreen';

export default function InventoryRoute() {
  return <StaffScreen title="Inventory" roles={['admin']} path="/inventory">
    <AdminWorkspace section="Inventory"><ManagementScreen section="Inventory" /></AdminWorkspace>
  </StaffScreen>;
}
