import React, { useState } from 'react';
import { Modal, Platform, ScrollView, Switch, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { api } from '../api/client';
import { ScreenHeader } from './Storefront';
import { AdminButton as StoreButton } from './AdminUI';
import { Feedback, Input, styles, useAdminAction } from './ManagementControls';

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const istOffset = 330 * 60 * 1000;

export const localDateTime = value => value ? new Date(Date.parse(value) + istOffset).toISOString().slice(0, 16) : '';
export function toTimestamp(value) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed) || !Number.isFinite(Date.parse(trimmed + '+05:30'))
      || localDateTime(trimmed + '+05:30') !== trimmed) {
    throw new Error('Enter a valid IST date and time in YYYY-MM-DDTHH:mm format.');
  }
  return trimmed + '+05:30';
}

export function categoryChoices(categories) {
  return categories.map(item => [
    item.id, item.parentId ? [categories.find(parent => parent.id === item.parentId)?.name, item.name].filter(Boolean).join(' / ') : item.name
  ]);
}

export function Choices({ label, value, options, onChange, disabled, multiple = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const title = multiple ? (value.length ? `${value.length} selected` : 'Choose products')
    : options.find(([key]) => key === value)?.[1] ?? 'Choose an option';
  const visible = options.filter(([, name]) => name.toLowerCase().includes(query.trim().toLowerCase()));

  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <StoreButton label={title} tone="light" icon="chevron-down" disabled={disabled} onPress={() => { setQuery(''); setOpen(true); }} />
    {open && <Modal visible animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.screen}>
        <ScreenHeader title={label} onBack={() => setOpen(false)} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {options.length > 8 && <Input label="Filter options" value={query} onChangeText={setQuery} />}
          {visible.map(([key, name]) => {
            const selected = multiple ? value.includes(key) : value === key;
            return <StoreButton key={key} tone={selected ? 'primary' : 'light'} icon={selected ? 'checkmark' : undefined}
              label={name} onPress={() => {
                if (multiple) onChange(selected ? value.filter(item => item !== key) : [...value, key]);
                else { onChange(key); setOpen(false); }
              }} />;
          })}
          {!visible.length && <Text style={styles.muted}>No matching options.</Text>}
          {multiple && <StoreButton label="Done" onPress={() => setOpen(false)} />}
        </ScrollView>
      </View>
    </Modal>}
  </View>;
}

export function Toggle({ label, value, onChange, disabled }) {
  return <View style={styles.split}>
    <Text style={styles.label}>{label}</Text>
    <Switch accessibilityLabel={label} value={Boolean(value)} disabled={disabled} onValueChange={onChange} />
  </View>;
}

function readWebImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

export function ImageField({ label, value, onChange, disabled, onUploadState }) {
  const { busy, feedback, run } = useAdminAction();

  const pick = () => run(async () => {
    onUploadState?.(1);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: imageTypes, copyToCacheDirectory: true, base64: false });
      if (result.canceled) return;
      const [asset] = result.assets;
      const contentType = asset.mimeType || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[asset.name.split('.').at(-1).toLowerCase()];
      const file = Platform.OS === 'web' ? asset.file : new File(asset.uri);
      if (!imageTypes.includes(contentType) || !file?.size || file.size > 4 * 1024 * 1024) {
        throw new Error('Choose a JPG, PNG, or WebP image up to 4 MB.');
      }
      const fileBase64 = Platform.OS === 'web' ? await readWebImage(file) : await file.base64();
      const { url } = await api.writeMarketplaceAdmin('media', { contentType, fileBase64 });
      onChange(url);
      return 'Image uploaded.';
    } finally {
      onUploadState?.(-1);
    }
  });

  return <View style={styles.field}>
    <Input label={label} value={value || ''} readOnly={disabled || busy} onChangeText={onChange} maxLength={1200} />
    <StoreButton label={busy ? 'Uploading image…' : 'Upload image'} tone="light" disabled={disabled || busy} onPress={pick} />
    <Feedback {...feedback} />
  </View>;
}

export function RecordInput({ record, update, field, label, disabled, ...props }) {
  return <Input label={label} value={String(record[field] ?? '')} onChangeText={value => update(field, value)}
    readOnly={disabled} {...props} />;
}
