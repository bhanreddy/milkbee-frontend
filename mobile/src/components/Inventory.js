import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { Alert } from '../utils/alerts';
import { Colors } from '../theme/colors';
import { Photo, deliveryLabel, money } from './Storefront';
import { AdminBadge, AdminEmpty, AdminHeading as SectionHeading, AdminLoading, AdminNotice, AdminButton as StoreButton } from './AdminUI';
import { Feedback, Input, Pager, RecordButton, styles, useAdminAction } from './ManagementControls';
import { categoryChoices, Choices, Toggle } from './InventoryFields';
import { BannerEditor, Banners, CategoryEditor } from './InventoryMerchandising';
import InventoryProductEditor, { ProductPreview, publicationChoices } from './InventoryProductEditor';
import InventoryReviews from './InventoryReviews';

const pageSize = 12;
const sections = [['products', 'Products'], ['categories', 'Categories'], ['banners', 'Promotions']];
const statuses = [
  ['all', 'All products'], ['available', 'Available'], ['limited_stock', 'Limited stock'], ['coming_soon', 'Coming soon'],
  ['sold_out', 'Sold out'], ['draft', 'Draft'], ['attention', 'Needs attention'], ['archived', 'Archived']
];
const sorts = [['updated', 'Recently updated'], ['name', 'Name'], ['stock', 'Lowest stock'], ['price', 'Lowest price'], ['featured', 'Featured']];
const productPath = id => 'products/' + encodeURIComponent(id);
const validOption = (choices, value) => choices.some(([key]) => key === value) ? value : choices[0][0];
const changeCount = (result, singular, plural) => `${result} ${result === 1 ? singular : plural}`;

function ProductActivity({ product }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [recipient, setRecipient] = useState('');
  const [kind, setKind] = useState('restock');
  const { busy, feedback, run } = useAdminAction();
  const path = productPath(product.id);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([api.getMarketplaceAdmin(path + '/interest', controller.signal), api.getMarketplaceAdmin(path + '/history', controller.signal)])
      .then(([interest, history]) => { if (!controller.signal.aborted) setData({ ...interest, ...history }); })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [path]);

  function notify() {
    Alert.alert('Create availability alerts?', 'Eligible customers will receive an alert in their MilkBee inbox.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Create alerts', onPress: () => run(async () => {
        const { created } = await api.writeMarketplaceAdmin(path + '/notify', { variantId: recipient, kind });
        const [interest, history] = await Promise.all([api.getMarketplaceAdmin(path + '/interest'), api.getMarketplaceAdmin(path + '/history')]);
        setData({ ...interest, ...history });
        return created ? `${changeCount(created, 'inbox alert', 'inbox alerts')} created.` : 'No eligible subscribers are waiting.';
      }) }
    ]);
  }

  return <View style={styles.panel}>
    <SectionHeading title="Alerts and change history" />
    <Feedback message={loadError} failure />
    <Feedback {...feedback} />
    {!data && !loadError && <ActivityIndicator color={Colors.primary} />}
    {data && <>
      {data.interest.some(item => item.waiting) ? <>
        {data.interest.map(item => <Text key={item.variantId || 'any'} style={styles.muted}>
          {item.label || 'Any pack'} · {item.waiting} waiting
        </Text>)}
        <Choices label="Recipients" options={ [['', 'All eligible subscribers'], ...product.variants.filter(pack => pack.active).map(pack => [pack.id, pack.label])]}
          value={recipient} disabled={busy} onChange={setRecipient} />
        <Choices label="Alert type" options={ [['restock', 'Restock'], ['launch', 'Launch']]} value={kind} disabled={busy} onChange={setKind} />
        <StoreButton label="Create inbox alerts" disabled={busy} onPress={notify} />
      </> : <Text style={styles.muted}>No customers are waiting.</Text>}
      {data.delivery.map(item => <Text key={item.kind} style={styles.muted}>{item.kind} · {item.created} created · {item.read} read</Text>)}
      {data.history.length ? data.history.map(item => <View key={item.id} style={styles.record}>
        <Text style={styles.heading}>{item.action.replaceAll('_', ' ')}</Text>
        <Text style={styles.muted}>{deliveryLabel(item.createdAt.slice(0, 10))}{item.details?.delta ? ` · ${item.details.delta} packs` : ''}</Text>
      </View>) : <Text style={styles.muted}>No changes recorded yet.</Text>}
    </>}
  </View>;
}

function ProductDetail({ product, onLoad, onClose, onEdit, onSaved }) {
  const [panel, setPanel] = useState('preview');
  const [stock, setStock] = useState(() => Object.fromEntries(product.variants.map(pack => [pack.id, String(pack.stock)])));
  const [reason, setReason] = useState('');
  const [publication, setPublication] = useState(product.publication);
  const { busy, feedback, run } = useAdminAction();
  const changed = product.variants.filter(pack => stock[pack.id] !== String(pack.stock));

  function savePublication() {
    const submit = () => run(async () => {
      await api.updateAdminPublication({ items: [{ id: product.id, revision: product.revision }], publication });
      onSaved('Publication saved.');
    });
    if (publication === 'archived' || product.publication === 'published' && publication !== 'published') {
      Alert.alert('Change product visibility?', 'This can close new bookings for this product.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Save', onPress: submit }
      ]);
    } else submit();
  }

  return <View style={styles.stack}>
    <StoreButton label="Back to products" tone="light" disabled={busy} onPress={onClose} />
    <SectionHeading title={product.name} detail={product.categoryName || 'Uncategorised'} />
    <View style={styles.actions}>
      <StoreButton label="Edit product" disabled={busy} onPress={() => onEdit(product)} />
      <StoreButton label="Duplicate as draft" tone="light" disabled={busy}
        onPress={() => Alert.alert('Duplicate as a draft?', 'The new draft gets fresh SKUs and starts with zero stock.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Duplicate', onPress: () => run(async () => {
            const result = await api.writeMarketplaceAdmin(productPath(product.id) + '/duplicate');
            onEdit(result.product);
          }) }
        ])} />
      <StoreButton label="Reload product" tone="light" disabled={busy} onPress={() => run(onLoad)} />
    </View>
    <View style={styles.actions}>
      {[['preview', 'Preview'], ['stock', 'Stock and publication'], ['alerts', 'Alerts and history'], ['reviews', 'Reviews']].map(([key, label]) =>
        <StoreButton key={key} label={label} disabled={busy} tone={panel === key ? 'primary' : 'light'} onPress={() => setPanel(key)} />)}
    </View>
    <Feedback {...feedback} />
    {panel === 'preview' && <ProductPreview product={product} />}
    {panel === 'stock' && <View style={styles.panel}>
      <Choices label="Publication" value={publication} options={publicationChoices} disabled={busy} onChange={setPublication} />
      <StoreButton label="Save publication" disabled={busy || publication === product.publication} onPress={savePublication} />
      <SectionHeading title="Pack stock" />
      {product.variants.map(pack => <View key={pack.id} style={styles.record}>
        <Text style={styles.heading}>{pack.label} · {money(pack.price)}</Text>
        <Text style={styles.muted}>{pack.sku} · {pack.status.replaceAll('_', ' ')}</Text>
        <Input label={`Stock for ${pack.sku}`} keyboardType="number-pad" value={stock[pack.id]} readOnly={busy}
          maxLength={9} onChangeText={value => setStock(current => ({ ...current, [pack.id]: value.replace(/\D/g, '') }))} />
      </View>)}
      {product.variants.length ? <>
        <Input label="Stock adjustment reason" value={reason} onChangeText={setReason} readOnly={busy} maxLength={240} />
        <StoreButton label="Save stock" tone="gold" disabled={busy || !reason.trim() || !changed.length || changed.some(pack => !stock[pack.id])}
          onPress={() => run(async () => {
            await api.adjustAdminInventory({ reason, items: changed.map(pack => ({ id: pack.id, revision: pack.revision, stock: Number(stock[pack.id]) })) });
            onSaved('Stock updated.');
          })} />
      </> : <Text style={styles.muted}>This product has no marketplace packs.</Text>}
    </View>}
    {panel === 'alerts' && <ProductActivity product={product} />}
    {panel === 'reviews' && <InventoryReviews productId={product.id} />}
  </View>;
}

function BulkActions({ products, busy, run, onSaved }) {
  const [publication, setPublication] = useState('published');
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const packs = products.flatMap(item => item.variants.filter(pack => pack.active));
  const canAdjust = packs.length > 0 && packs.length <= 50 && /^-?\d+$/.test(delta) && Number(delta) !== 0 && reason.trim();
  return <View style={styles.panel}>
    <SectionHeading title={changeCount(products.length, 'product selected', 'products selected')} />
    <Choices label="Publication" value={publication} options={publicationChoices} onChange={setPublication} disabled={busy} />
    <StoreButton label="Apply publication" disabled={busy} onPress={() => Alert.alert('Change publication?', 'Apply the selected status to all selected products.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Apply', onPress: () => run(async () => {
        await api.updateAdminPublication({ publication, items: products.map(({ id, revision }) => ({ id, revision })) });
        onSaved('Publication updated.');
      }) }
    ])} />
    <Text style={styles.muted}>{changeCount(packs.length, 'active pack', 'active packs')} selected. Adjust up to 50 packs at once.</Text>
    <Input label="Stock change per pack (use a negative number to deduct)" value={delta} onChangeText={setDelta} readOnly={busy} maxLength={10} />
    <Input label="Adjustment reason" value={reason} onChangeText={setReason} readOnly={busy} maxLength={240} />
    <StoreButton label="Apply stock adjustment" disabled={busy || !canAdjust} onPress={() => Alert.alert('Adjust stock?', 'Apply this change to all selected active packs.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Apply', onPress: () => run(async () => {
        await api.adjustAdminInventory({ reason, items: packs.map(({ id, revision }) => ({ id, revision, delta: Number(delta) })) });
        onSaved('Stock adjusted.');
      }) }
    ])} />
  </View>;
}

export default function Inventory() {
  const params = useLocalSearchParams();
  const initialFilters = {
    q: typeof params.q === 'string' ? params.q.slice(0, 100) : '',
    category: typeof params.category === 'string' ? params.category : '',
    status: validOption(statuses, params.status), sort: validOption(sorts, params.sort)
  };
  const section = validOption(sections, params.tab);
  const [filters, setFilters] = useState(initialFilters);
  const [submitted, setSubmitted] = useState(initialFilters);
  const [page, setPage] = useState(() => /^\d{1,4}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1);
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState(null);
  const requestKey = JSON.stringify([section, submitted, page, revision]);
  const { data, error: loadError } = response?.key === requestKey ? response : {};
  const [focus, setFocus] = useState(null);
  const [selected, setSelected] = useState([]);
  const [notice, setNotice] = useState('');
  const { busy, feedback, run } = useAdminAction();

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    Promise.all([
      api.getMarketplaceAdmin('categories', signal),
      section === 'products' ? api.getAdminProducts({ ...submitted, page, limit: pageSize }, signal) : null,
      section === 'banners' ? api.getMarketplaceAdmin('banners', signal) : null,
      section !== 'categories' ? api.getMarketplaceAdmin('product-options', signal) : null
    ]).then(([categoryData, catalog, bannerData, options]) => {
      if (!signal.aborted) {
        setResponse({ key: requestKey, data: { categories: categoryData.categories, catalog, banners: bannerData?.banners,
          products: options?.products, loadedAt: Date.now() } });
      }
    }).catch(error => { if (!signal.aborted) setResponse({ key: requestKey, error: error.message }); });
    return () => controller.abort();
  }, [section, submitted, page, requestKey]);

  const refresh = () => {
    setSelected([]);
    setRevision(value => value + 1);
  };
  const close = () => { setFocus(null); refresh(); };
  const saved = message => { setNotice(message); close(); };
  const detail = async id => {
    const { product } = await api.getAdminProduct(id);
    setFocus(current => ({ type: 'detail', item: product, version: (current?.version ?? 0) + 1 }));
  };
  const applyFilters = next => { setFilters(next); setSubmitted(next); setSelected([]); setPage(1); };
  const changeSection = name => { setNotice(''); router.setParams({ tab: name }); setFocus(null); setSelected([]); };

  if (data && section === 'products' && focus?.type === 'editor') return <InventoryProductEditor product={focus.item} categories={data.categories}
    products={data.products} onClose={close} onSaved={saved} />;
  if (data && section === 'products' && focus?.type === 'detail') return <ProductDetail key={focus.version} product={focus.item} onLoad={() => detail(focus.item.id)}
    onClose={close} onSaved={saved} onEdit={item => setFocus({ type: 'editor', item })} />;
  if (data && section === 'categories' && focus?.type === 'category') return <CategoryEditor item={focus.item} categories={data.categories} onClose={close} onSaved={saved} />;
  if (data && section === 'banners' && focus?.type === 'banner') return <BannerEditor item={focus.item} categories={data.categories}
    products={data.products} onClose={close} onSaved={saved} />;

  const catalog = data?.catalog;
  return <View style={styles.stack}>
    <View style={styles.actions}>
      {sections.map(([name, label]) => <StoreButton key={name} label={label} disabled={busy}
        selected={section === name} tone={section === name ? 'primary' : 'light'} onPress={() => changeSection(name)} />)}
      <StoreButton label="Refresh inventory" icon="refresh-outline" iconOnly tone="light" disabled={busy || !response || response.key !== requestKey} onPress={refresh} />
    </View>
    <Feedback message={notice} />
    <Feedback {...feedback} />
    {loadError ? <AdminNotice message={loadError} onRetry={refresh} /> : !data ? <AdminLoading label="Loading inventory" /> : <>
      {section === 'products' && <>
        <View style={styles.split}>
          <SectionHeading title="Product catalog" detail={`${catalog.total} matching ${catalog.total === 1 ? 'product' : 'products'}`} />
          <StoreButton label="New product" icon="add" disabled={busy} onPress={() => setFocus({ type: 'editor' })} />
        </View>
        <View style={styles.panel}>
          <View style={styles.actions}>{statuses.filter(([key]) => key !== 'archived').map(([key, label]) => (
            <StoreButton key={key} tone={submitted.status === key ? 'primary' : 'light'} selected={submitted.status === key} disabled={busy}
              label={`${label} · ${catalog.metrics?.[key] ?? 0}`} onPress={() => applyFilters({ ...submitted, status: key })} />
          ))}</View>
          <Input label="Search products or SKU" value={filters.q} readOnly={busy} maxLength={100}
            onChangeText={q => setFilters(current => ({ ...current, q }))}
            onSubmitEditing={() => applyFilters({ ...filters, q: filters.q.trim() })} />
          <Choices label="Category" value={filters.category} options={ [['', 'All categories'], ...categoryChoices(data.categories)]}
            disabled={busy} onChange={category => setFilters(current => ({ ...current, category }))} />
          <Choices label="Status" value={filters.status} options={statuses} disabled={busy}
            onChange={status => setFilters(current => ({ ...current, status }))} />
          <Choices label="Sort by" value={filters.sort} options={sorts} disabled={busy}
            onChange={sort => setFilters(current => ({ ...current, sort }))} />
          <View style={styles.actions}>
            <StoreButton label="Apply filters" icon="options-outline" disabled={busy} onPress={() => applyFilters({ ...filters, q: filters.q.trim() })} />
            <StoreButton label="Clear filters" tone="light" disabled={busy} onPress={() => applyFilters({ q: '', category: '', status: 'all', sort: 'updated' })} />
          </View>
        </View>
        {catalog.products.length > 0 && <Toggle label="Select products on this page" disabled={busy}
          value={selected.length === catalog.products.length}
          onChange={value => setSelected(value ? catalog.products.map(item => item.id) : [])} />}
        {selected.length > 0 && <BulkActions products={catalog.products.filter(item => selected.includes(item.id))} busy={busy} run={run} onSaved={saved} />}
        {catalog.products.length ? catalog.products.map(item => <View key={item.id} style={styles.record}>
          <RecordButton title={item.name} disabled={busy} onPress={() => run(() => detail(item.id))}
            leading={<Photo uri={item.image} style={localStyles.thumb} />}
            detail={`${item.categoryName || 'Uncategorised'} · ${item.legacyMilk && !item.variantCount ? 'Sold by the litre' : item.stock + ' in stock'}`}
            trailing={<AdminBadge label={statusLabel(item.status)} tone={stockTones[item.status] || 'quiet'} />} />
          <Toggle label={`Select ${item.name}`} disabled={busy} value={selected.includes(item.id)}
            onChange={value => setSelected(current => value ? [...current, item.id] : current.filter(id => id !== item.id))} />
        </View>) : <AdminEmpty icon="cube-outline" title="No matching products" detail="Change the filters or add a product." />}
        <Pager page={page} hasMore={catalog.total > page * pageSize} disabled={busy}
          onChange={value => { setSelected([]); setPage(value); }} />
      </>}
      {section === 'categories' && <>
        <StoreButton label="Add category" disabled={busy} onPress={() => setFocus({ type: 'category' })} />
        {categoryChoices(data.categories).map(([id, label]) => {
          const item = data.categories.find(category => category.id === id);
          return <View key={id} style={styles.record}>
            <StoreButton label={label} tone="light" icon="chevron-forward" disabled={busy}
              onPress={() => setFocus({ type: 'category', item })} />
            {(!item.active || item.nameTe) && <Text style={styles.muted}>{[item.nameTe, !item.active && 'Hidden'].filter(Boolean).join(' · ')}</Text>}
          </View>;
        })}
      </>}
      {section === 'banners' && <Banners banners={data.banners} now={data.loadedAt} disabled={busy}
        onEdit={item => setFocus({ type: 'banner', item })}
        onChange={(path, body) => run(async () => {
          await api.writeMarketplaceAdmin(path, body, 'PUT');
          saved('Banner updated.');
        })} />}
    </>}
  </View>;
}

const stockTones = { available: 'success', limited_stock: 'warning', sold_out: 'danger', coming_soon: 'info' };
const statusLabel = value => value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());

const localStyles = StyleSheet.create({
  thumb: { width: 46, height: 46, borderRadius: 10 }
});
