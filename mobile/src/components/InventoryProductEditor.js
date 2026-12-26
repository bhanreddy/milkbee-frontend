import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api/client';
import { Alert } from '../utils/alerts';
import { Photo, money } from './Storefront';
import { AdminHeading as SectionHeading, AdminButton as StoreButton } from './AdminUI';
import { Feedback, styles, useAdminAction } from './ManagementControls';
import { categoryChoices, Choices, ImageField, localDateTime, RecordInput, Toggle, toTimestamp } from './InventoryFields';

export const publicationChoices = [
  ['draft', 'Draft'], ['coming_soon', 'Coming soon'], ['published', 'Published'], ['archived', 'Archived']
];
const units = [['g', 'Grams'], ['kg', 'Kilograms'], ['ml', 'Millilitres'], ['l', 'Litres'], ['piece', 'Pieces'], ['pack', 'Packs'], ['custom', 'Custom']];
const stockChoices = [['', 'Automatic'], ['available', 'Available'], ['limited_stock', 'Limited stock'], ['sold_out', 'Sold out']];
const stages = ['Product details', 'Prices, packs and stock', 'Availability and merchandising', 'Review and publish'];
const productFields = [
  ['name', 'Product name', 120], ['source', 'Verified farm or producer', 160], ['teaser', 'Short description', 220],
  ['description', 'Detailed description', 6000, true], ['attributes', 'Product attributes', 1000, true],
  ['nutrition', 'Verified ingredients or nutrition', 2000, true], ['evidenceUrl', 'Supporting reference URL', 1200]
];
const packFields = [
  ['label', 'Pack label'], ['sku', 'SKU'], ['packSize', 'Size', 'decimal-pad'], ['price', 'Selling price (₹)', 'decimal-pad'],
  ['mrp', 'MRP (₹, optional)', 'decimal-pad'], ['taxRate', 'Included tax (%)', 'decimal-pad'], ['purchaseLimit', 'Limit per order', 'number-pad'],
  ['stock', 'Stock on hand', 'number-pad'], ['threshold', 'Low-stock threshold', 'number-pad']
];
const initialProduct = { name: '', publication: 'draft', variants: [], relatedIds: [], tags: [], homepage: true, notifyEnabled: true };
const newPack = { unit: 'pack', packSize: 1, stock: 0, threshold: 5, taxRate: 0, active: true };
const productPath = id => 'products/' + encodeURIComponent(id);

export function ProductPreview({ product }) {
  return <View style={styles.panel}>
    <Photo uri={product.images?.find(Boolean) || product.image} style={{ height: 180, borderRadius: 10 }} />
    <SectionHeading title={product.name || 'Unnamed product'} detail={(product.status || product.publication).replaceAll('_', ' ')} />
    {product.teaser ? <Text style={styles.muted}>{product.teaser}</Text> : null}
    {product.legacyMilk && product.legacyPrice ? <Text style={styles.heading}>
      {money(product.legacyPrice)} / litre · Trial {money(product.trialPrice === '' ? product.legacyPrice : product.trialPrice ?? product.legacyPrice)} / litre
    </Text> : null}
    {product.variants.map((pack, index) => <Text key={pack.id || index} style={styles.heading}>
      {pack.label || 'Unnamed pack'} · {pack.price ? money(pack.price) : 'Price required'}
    </Text>)}
  </View>;
}

export default function InventoryProductEditor({ product, categories, products, onClose, onSaved }) {
  const [stage, setStage] = useState(0);
  const [uploads, setUploads] = useState(0);
  const [record, setRecord] = useState(() => ({
    ...(product || initialProduct),
    images: product?.images?.length ? product.images : [''],
    launchAt: localDateTime(product?.launchAt),
    restockDate: product?.restockDate?.slice(0, 10) || '',
    tags: product?.tags?.join(', ') || ''
  }));
  const { busy, feedback, run } = useAdminAction();
  const locked = busy || uploads > 0;
  const update = (field, value) => setRecord(current => ({ ...current, [field]: value }));
  const setUpload = delta => setUploads(count => count + delta);
  const editPack = (index, field, value) => setRecord(current => ({
    ...current, variants: current.variants.map((pack, position) => index === position ? { ...pack, [field]: value } : pack)
  }));
  const related = new Map(products.filter(item => item.id !== product?.id).map(item => [item.id, item.name]));
  record.relatedIds.forEach(id => { if (!related.has(id)) related.set(id, id); });

  function save(action) {
    const publication = action || record.publication;
    const submit = () => run(async () => {
      if (!record.name.trim()) { setStage(0); throw new Error('Enter a product name.'); }
      if (publication !== 'draft' && !record.categoryId) { setStage(0); throw new Error('Choose a category.'); }
      const launchAt = action === 'published' ? null : toTimestamp(record.launchAt);
      if (action === 'coming_soon' && (!launchAt || Date.parse(launchAt) <= Date.now())) {
        setStage(2);
        throw new Error('Enter a future launch time.');
      }
      const body = {
        ...record, launchAt, publication, images: record.images.filter(Boolean),
        tags: record.tags.split(',').map(value => value.trim()).filter(Boolean)
      };
      await api.writeMarketplaceAdmin(product ? productPath(product.id) : 'products', body, product ? 'PUT' : 'POST');
      onSaved('Product saved.');
    });
    if (product?.publication === 'published' && publication !== 'published') {
      Alert.alert('Change product visibility?', 'This can close new bookings for this product.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Save', onPress: submit }
      ]);
    } else submit();
  }

  return <View style={styles.stack}>
    <StoreButton label="Back to products" tone="light" disabled={locked} onPress={onClose} />
    <SectionHeading title={product ? 'Edit product' : 'New product'} />
    <View style={styles.actions}>{stages.map((label, index) => <StoreButton key={label} label={label}
      disabled={locked} tone={stage === index ? 'primary' : 'light'} onPress={() => setStage(index)} />)}</View>
    {stage === 0 && <View style={styles.panel}>
      {!product ? <Toggle label="Offer by the litre in Plans and Trial" disabled={locked} value={record.legacyMilk}
        onChange={value => update('legacyMilk', value)} /> : null}
      {productFields.map(([field, label, maxLength, multiline]) => <RecordInput key={field} record={record}
        field={field} label={label} update={update} maxLength={maxLength} multiline={multiline} disabled={locked} />)}
      <Choices label="Category" value={record.categoryId || ''} options={ [['', 'Choose a category'], ...categoryChoices(categories)]}
        disabled={locked} onChange={value => update('categoryId', value)} />
      {record.images.map((image, index) => <View key={index} style={styles.record}>
        <ImageField label={`Product image ${index + 1}`} value={image} disabled={locked} onUploadState={setUpload}
          onChange={value => setRecord(current => ({ ...current, images: current.images.map((url, i) => i === index ? value : url) }))} />
        <StoreButton label="Remove image" tone="light" disabled={locked}
          onPress={() => update('images', record.images.filter((_, position) => position !== index))} />
      </View>)}
      <StoreButton label="Add image" tone="light" disabled={locked || record.images.length === 8}
        onPress={() => update('images', [...record.images, ''])} />
    </View>}
    {stage === 1 && <View style={styles.panel}>
      {record.legacyMilk ? <>
        <RecordInput record={record} update={update} field="legacyPrice" label="Milk price per litre (₹)"
          keyboardType="decimal-pad" disabled={locked} />
        <RecordInput record={record} update={update} field="trialPrice" label="Trial price per litre (₹, optional)"
          keyboardType="decimal-pad" disabled={locked} />
        <Text style={styles.muted}>Leave the trial price blank to use the milk price.</Text>
      </> : null}
      {record.variants.map((pack, index) => <View key={pack.id || index} style={styles.record}>
        <Text style={styles.heading}>{`Pack ${index + 1}`}</Text>
        {packFields.map(([field, label, keyboardType]) => <RecordInput key={field} record={pack} field={field} label={label}
          keyboardType={keyboardType} disabled={locked} update={(key, value) => editPack(index, key, value)} />)}
        <Choices label="Unit" value={pack.unit} options={units} disabled={locked} onChange={value => editPack(index, 'unit', value)} />
        <Choices label="Stock control" value={pack.override || ''} options={stockChoices} disabled={locked}
          onChange={value => editPack(index, 'override', value)} />
        {[['active', 'Active pack'], ['subscriptionEligible', 'Future subscription eligibility'], ['showStock', 'Show remaining stock']].map(([field, label]) => (
          <Toggle key={field} label={label} disabled={locked} value={pack[field]} onChange={value => editPack(index, field, value)} />
        ))}
        {!pack.id && <StoreButton label="Remove pack" tone="light" disabled={locked}
          onPress={() => update('variants', record.variants.filter((_, position) => position !== index))} />}
      </View>)}
      <StoreButton label="Add pack" tone="light" disabled={locked || record.variants.length === 24}
        onPress={() => update('variants', [...record.variants, { ...newPack }])} />
    </View>}
    {stage === 2 && <View style={styles.panel}>
      <Choices label="Publication" value={record.publication} options={publicationChoices} disabled={locked}
        onChange={value => update('publication', value)} />
      {[
        ['launchAt', 'Launch time in IST (YYYY-MM-DDTHH:mm)', 16], ['restockDate', 'Expected restock date (YYYY-MM-DD)', 10],
        ['priority', 'Display priority', 6], ['seasonal', 'Seasonal label', 40], ['badge', 'Promotional badge', 40],
        ['tags', 'Tags (comma separated)', 450], ['highlights', 'Product highlights', 600]
      ].map(([field, label, maxLength]) => <RecordInput key={field} record={record} field={field} label={label} update={update}
        disabled={locked} maxLength={maxLength} />)}
      {[['notifyEnabled', 'Enable availability alerts'], ['featured', 'Featured product'], ['homepage', 'Show on the homepage']].map(([field, label]) => (
        <Toggle key={field} label={label} value={record[field]} disabled={locked} onChange={value => update(field, value)} />
      ))}
      <Choices label="Related products" multiple value={record.relatedIds} options={[...related]} disabled={locked}
        onChange={value => { if (value.length <= 10) update('relatedIds', value); }} />
      <Text style={styles.muted}>Choose up to 10 related products.</Text>
    </View>}
    {stage === 3 && <>
      <ProductPreview product={{ ...record, status: undefined }} />
      <View style={styles.actions}>
        <StoreButton label="Save selected status" disabled={locked} onPress={() => save()} />
        <StoreButton label="Save draft" tone="light" disabled={locked} onPress={() => save('draft')} />
        <StoreButton label="Schedule launch" tone="light" disabled={locked} onPress={() => save('coming_soon')} />
        <StoreButton label="Publish now" tone="gold" disabled={locked} onPress={() => save('published')} />
      </View>
    </>}
    <Feedback {...feedback} />
  </View>;
}
