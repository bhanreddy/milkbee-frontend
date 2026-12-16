import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../api/client';
import { AdminBadge, AdminButton, AdminEmpty, AdminHeading, AdminLoading, AdminNotice } from './AdminUI';
import { Pager, Search, styles } from './ManagementControls';
import { Photo, money } from './Storefront';

const pageSize = 12;
const title = value => value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
const stockTones = { available: 'success', limited_stock: 'warning', sold_out: 'danger', coming_soon: 'info' };

function DemoInventory() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const listKey = JSON.stringify([page, query, revision]);
  const { data: result, error } = response?.key === listKey ? response : {};

  useEffect(() => {
    const controller = new AbortController();
    api.getMarket({ q: query, page, limit: pageSize, sort: 'name' }, controller.signal).then(data => {
      if (!controller.signal.aborted) setResponse({ key: listKey, data });
    }).catch(failure => {
      if (!controller.signal.aborted) setResponse({ key: listKey, error: failure.message });
    });
    return () => controller.abort();
  }, [page, query, listKey]);

  return <View style={styles.stack}>
    <View style={styles.panel}>
      <AdminHeading title="Sample catalog" detail="Browse products and stock. Editing products, categories, and promotions requires a connected store." />
    </View>
    <Search label="Search products or SKU" text={search} setText={setSearch} onSearch={() => {
      setPage(1);
      setQuery(search.trim());
      setRevision(value => value + 1);
    }} />
    {error ? <AdminNotice message={error} onRetry={() => setRevision(value => value + 1)} />
      : !result ? <AdminLoading label="Loading sample catalog" /> : result.products.length ?
        <View style={styles.panel}>{result.products.map(product => {
          const stock = product.variants.reduce((sum, pack) => sum + pack.stock, 0);
          const detail = [product.categoryName, product.startingPrice == null ? null : money(product.startingPrice),
            product.legacyMilk ? 'Milk bookings' : `${stock} packs in stock`].filter(Boolean).join(' · ');
          return <View key={product.id} style={localStyles.product}>
            <Photo uri={product.image} style={localStyles.thumb} />
            <View style={localStyles.productCopy}>
              <Text style={styles.heading}>{product.name}</Text>
              <Text style={styles.muted}>{detail}</Text>
              <AdminBadge label={title(product.status)} tone={stockTones[product.status] || 'quiet'} />
            </View>
          </View>;
        })}</View> : <AdminEmpty icon="cube-outline" title="No matching products" />}
    <Pager page={page} hasMore={result?.total > page * pageSize} onChange={setPage} />
  </View>;
}

function DemoLabReport() {
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const { report, error } = response?.revision === revision ? response : {};
  useEffect(() => {
    const controller = new AbortController();
    api.getLabReport(controller.signal).then(data => {
      if (!controller.signal.aborted) setResponse({ revision, report: data.report });
    }).catch(failure => {
      if (!controller.signal.aborted) setResponse({ revision, error: failure.message });
    });
    return () => controller.abort();
  }, [revision]);
  return <View style={styles.stack}>
    <View style={styles.panel}>
      <AdminHeading title="Sample batch report" detail="Publishing and editing batch reports requires a connected store." />
    </View>
    {error ? <AdminNotice message={error} onRetry={() => setRevision(value => value + 1)} />
      : report ? <View style={styles.panel}>
        <AdminHeading title={report.batchId} detail={[report.date, report.farmLocation].filter(Boolean).join(' · ')} />
        {(report.parameters || []).map((row, index) => <View key={index} style={styles.record}>
          <Text style={styles.heading}>{row.test}</Text>
          <Text style={styles.muted}>{[row.value, row.benchmark, row.result].filter(Boolean).join(' · ')}</Text>
        </View>)}
      </View> : <AdminLoading label="Loading sample report" />}
  </View>;
}

const demoLinks = {
  Customers: ['Open delivery manifest', '/admin?section=manifest&day=1'],
  home: ['View storefront', '/'],
  slots: ['Preview delivery booking', '/one-time'],
  plans: ['View milk plans', '/plans'],
  referral: ['View Gold Coins', '/account']
};

export default function DemoManagement({ section }) {
  if (section === 'Inventory') return <DemoInventory />;
  if (section === 'Lab reports') return <DemoLabReport />;
  const [label, href] = demoLinks[section] || [];
  return <AdminEmpty icon={section === 'password' ? 'lock-closed-outline' : 'server-outline'} title="Connected store required"
    detail="This demo uses a shared sample account. Live customer records and store settings are available with an administrator account on a connected store.">
    {href ? <AdminButton label={label} href={href} tone="light" endIcon="arrow-forward" /> : null}
  </AdminEmpty>;
}

const localStyles = StyleSheet.create({
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 62, height: 62, borderRadius: 10 },
  productCopy: { flex: 1, minWidth: 0, gap: 4 }
});
