import React from 'react';
import MarketScreen from '../../screens/MarketScreen';
import { asTab } from '../../components/TabContent';

function CartRoute() {
  return <MarketScreen cart />;
}

export default asTab(CartRoute);
