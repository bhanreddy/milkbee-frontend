import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api/client';
import { Alert } from '../utils/alerts';
import { Photo } from './Storefront';
import { AdminHeading as SectionHeading, AdminButton as StoreButton } from './AdminUI';
import { Feedback, styles, useAdminAction } from './ManagementControls';
import { categoryChoices, Choices, ImageField, localDateTime, RecordInput, Toggle, toTimestamp } from './InventoryFields';

const themes = [['midnight', 'Midnight blue'], ['oat', 'Oat'], ['orchard', 'Orchard']];
const destinations = [['all', 'Full catalog'], ['upcoming', 'Coming soon collection'], ['category', 'Category'], ['product', 'Product']];
const bannerDates = [
  ['startAt', 'Start time in IST (YYYY-MM-DDTHH:mm)'], ['endAt', 'End time in IST (YYYY-MM-DDTHH:mm)'],
  ['bannerLaunchAt', 'Promoted launch time in IST (YYYY-MM-DDTHH:mm)']
];
const bannerDefaults = { theme: 'midnight', destination: 'all', cta: 'Explore products', active: false, archived: false };
const bannerPath = id => 'banners/' + encodeURIComponent(id);

function BannerPreview({ banner }) {
  return <View style={styles.panel}>
    <SectionHeading title={banner.title || 'Untitled banner'} detail={banner.subtitle} />
    <Text style={styles.muted}>{banner.cta}</Text>
    {banner.desktopImage && <Photo uri={banner.desktopImage} style={{ height: 150, borderRadius: 10 }} />}
    {banner.mobileImage && banner.mobileImage !== banner.desktopImage &&
      <Photo uri={banner.mobileImage} style={{ height: 150, borderRadius: 10 }} />}
  </View>;
}

export function CategoryEditor({ item, categories, onClose, onSaved }) {
  const [record, setRecord] = useState(item || { active: true, priority: 0 });
  const [uploads, setUploads] = useState(0);
  const { busy, feedback, run } = useAdminAction();
  const locked = busy || uploads > 0;
  const update = (key, value) => setRecord(current => ({ ...current, [key]: value }));
  const parents = categories.filter(category => !category.parentId && category.id !== item?.id);
  return <View style={styles.panel}>
    <SectionHeading title={item ? 'Edit category' : 'New category'} />
    <RecordInput record={record} update={update} field="name" label="Category name" maxLength={100} disabled={locked} />
    <RecordInput record={record} update={update} field="nameTe" label="Telugu name (optional)" maxLength={100} disabled={locked} />
    <Choices label="Parent category" value={record.parentId || ''} options={ [['', 'Top level'], ...categoryChoices(parents)]}
      disabled={locked} onChange={value => update('parentId', value)} />
    <ImageField label="Category image" value={record.image} disabled={locked} onUploadState={delta => setUploads(count => count + delta)}
      onChange={value => update('image', value)} />
    <RecordInput record={record} update={update} field="priority" label="Display priority" maxLength={6} disabled={locked} />
    <Toggle label="Visible to customers" value={record.active} disabled={locked} onChange={value => update('active', value)} />
    <View style={styles.actions}>
      <StoreButton label="Save category" disabled={locked} onPress={() => run(async () => {
        await api.writeMarketplaceAdmin(item ? 'categories/' + encodeURIComponent(item.id) : 'categories', record, item ? 'PUT' : 'POST');
        onSaved('Category saved.');
      })} />
      <StoreButton label="Back" tone="light" disabled={locked} onPress={onClose} />
    </View>
    <Feedback {...feedback} />
  </View>;
}

export function BannerEditor({ item, categories, products, onClose, onSaved }) {
  const [record, setRecord] = useState(() => ({
    ...bannerDefaults, ...item, priority: item?.priority ?? 0,
    ...Object.fromEntries(bannerDates.map(([key]) => [key, localDateTime(item?.[key])]))
  }));
  const [uploads, setUploads] = useState(0);
  const [preview, setPreview] = useState(false);
  const { busy, feedback, run } = useAdminAction();
  const locked = busy || uploads > 0;
  const update = (key, value) => setRecord(current => ({ ...current, [key]: value }));
  const productChoices = new Map(products.map(product => [product.id, product.name]));
  if (record.productId && !productChoices.has(record.productId)) productChoices.set(record.productId, record.productId);

  return <View style={styles.panel}>
    <SectionHeading title={item ? 'Edit promotional banner' : 'New promotional banner'} />
    {[
      ['title', 'Title', 130], ['subtitle', 'Subtitle', 250], ['cta', 'Button label', 50], ['priority', 'Display priority', 6],
      ...bannerDates.map(([field, label]) => [field, label, 16])
    ].map(([field, label, maxLength]) => <RecordInput key={field} record={record} field={field} label={label}
      update={update} maxLength={maxLength} disabled={locked} />)}
    <Choices label="Palette" value={record.theme} options={themes} disabled={locked} onChange={value => update('theme', value)} />
    <Choices label="Destination" value={record.destination} options={destinations} disabled={locked} onChange={value => update('destination', value)} />
    {record.destination === 'category' && <Choices label="Destination category" value={record.categoryId}
      options={categoryChoices(categories)} disabled={locked} onChange={value => update('categoryId', value)} />}
    {record.destination === 'product' && <Choices label="Destination product" value={record.productId}
      options={[...productChoices]} disabled={locked} onChange={value => update('productId', value)} />}
    {[['desktopImage', 'Desktop image'], ['mobileImage', 'Mobile image']].map(([field, label]) => <ImageField key={field}
      label={label} value={record[field]} disabled={locked} onUploadState={delta => setUploads(count => count + delta)}
      onChange={value => update(field, value)} />)}
    <Toggle label="Enable when scheduled" value={record.active} disabled={locked} onChange={value => update('active', value)} />
    {item?.archived && <Toggle label="Archived" value={record.archived} disabled={locked} onChange={value => update('archived', value)} />}
    {preview && <BannerPreview banner={record} />}
    <View style={styles.actions}>
      <StoreButton label="Save banner" disabled={locked} onPress={() => run(async () => {
        const dates = Object.fromEntries(bannerDates.map(([field]) => [field, toTimestamp(record[field])]));
        await api.writeMarketplaceAdmin(item ? bannerPath(item.id) : 'banners', { ...record, ...dates }, item ? 'PUT' : 'POST');
        onSaved('Banner saved.');
      })} />
      <StoreButton label={preview ? 'Hide preview' : 'Preview'} tone="light" onPress={() => setPreview(current => !current)} />
      <StoreButton label="Back" tone="light" disabled={locked} onPress={onClose} />
    </View>
    <Feedback {...feedback} />
  </View>;
}

export function Banners({ banners, now, disabled, onEdit, onChange }) {
  const [preview, setPreview] = useState(null);
  const active = banners.filter(item => !item.archived);

  return <View style={styles.stack}>
    <StoreButton label="New banner" disabled={disabled} onPress={() => onEdit(null)} />
    {banners.map(item => {
      const expired = item.endAt && Date.parse(item.endAt) <= now;
      const upcoming = item.startAt && Date.parse(item.startAt) > now;
      const status = item.archived ? 'Archived' : !item.active ? 'Disabled' : expired ? 'Expired' : upcoming ? 'Scheduled' : 'Active';
      const index = active.indexOf(item);
      return <View key={item.id} style={styles.panel}>
        <SectionHeading title={item.title} detail={`${status} · Priority ${item.priority}`} />
        {preview === item.id && <BannerPreview banner={item} />}
        <View style={styles.actions}>
          <StoreButton label="Edit" tone="light" disabled={disabled} onPress={() => onEdit(item)} />
          <StoreButton label={preview === item.id ? 'Hide preview' : 'Preview'} tone="light"
            onPress={() => setPreview(current => current === item.id ? null : item.id)} />
          {!item.archived && <StoreButton label={item.active ? 'Disable' : 'Enable'} tone="light" disabled={disabled}
            onPress={() => onChange(bannerPath(item.id), { ...item, active: !item.active })} />}
          {index > 0 && <StoreButton label="Move up" tone="light" disabled={disabled}
            onPress={() => onChange(bannerPath(item.id), { ...item, priority: active[index - 1].priority + 1 })} />}
          {!item.archived && expired && <StoreButton label="Archive" tone="light" disabled={disabled}
            onPress={() => Alert.alert('Archive banner?', 'The banner will be removed from the storefront.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Archive', onPress: () => onChange(bannerPath(item.id), { ...item, active: false, archived: true }) }
            ])} />}
        </View>
      </View>;
    })}
    {!banners.length && <Text style={styles.muted}>No promotional banners yet.</Text>}
  </View>;
}
