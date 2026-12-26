import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { api } from '../api/client';
import { Colors } from '../theme/colors';
import { Photo } from './Storefront';
import { AdminHeading as SectionHeading, AdminButton as StoreButton } from './AdminUI';
import { Choices, ImageField, Toggle } from './InventoryFields';
import { Feedback, Input, styles, useAdminAction } from './ManagementControls';

const homeGroups = [
  ['Hero', null, [['heroTitle', 'Heading', 85], ['heroDetail', 'Description', 240], ['heroAction', 'Button label', 36]]],
  ['Header and search', null, [['coinsLabel', 'Coin button label', 22], ['searchPlaceholder', 'Shop search placeholder', 60]]],
  ['Referral', 'referralVisible', [['referralTitle', 'Heading', 75], ['referralAction', 'Button label', 32]]],
  ['Milk', null, [['milkTitle', 'Heading', 60], ['milkDetail', 'Description', 180], ['milkAction', 'Link label', 36], ['milkNote', 'Note', 160]]],
  ['Milk plans', 'plansVisible', [['plansTitle', 'Title', 30], ['plansDetail', 'Description', 65]]],
  ['Trial', 'trialVisible', [['trialTitle', 'Title', 30], ['trialDetail', 'Description', 65]]],
  ['Batch lab report', 'reportVisible', [['reportTitle', 'Title', 40], ['reportDetail', 'Description', 85]]],
  ['Promotions', 'promotionsVisible', []],
  ['Next delivery', null, [['deliveryTitle', 'Title', 40]]]
];

const title = { home: 'Home screen', slots: 'Delivery windows', plans: 'Milk plans', pricing: 'Gold Coin limits', referral: 'Referral coins' };
const description = {
  home: 'Update the text and photo customers see on Home. Manage featured milk products in Inventory.',
  slots: 'Available windows appear at sign-up, in customer preferences, and when booking milk. Enter times in IST.',
  plans: 'Edit the schedule, availability, and rate for new bookings. Leave the plan rate blank to use each milk’s price from Inventory.',
  pricing: 'Enter 0 to turn off redemption for that type of booking.',
  referral: 'Choose how many coins a qualifying paid delivery earns. Rewards are limited to one per day for each referred customer.'
};

const frequencies = [['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends']];
const coinLimits = [['subscriptionCoins', 'Milk plan coin limit'], ['trialCoins', 'Trial coin limit'], ['shopCoins', 'Shop order coin limit']];

function HomeFields({ value, update, disabled, onUploadState }) {
  return homeGroups.map(([group, visibility, fields]) => <View key={group} style={styles.panel}>
    <Text style={styles.heading}>{group}</Text>
    {visibility ? <Toggle label="Show on Home" value={value[visibility]} disabled={disabled}
      onChange={enabled => update(visibility, enabled)} /> : null}
    {fields.map(([key, label, maxLength]) => <Input key={key} label={label} maxLength={maxLength} readOnly={disabled}
      value={value[key]} onChangeText={text => update(key, text)} />)}
    {group === 'Hero' ? <>
      <Photo uri={value.heroImage} style={{ height: 150, borderRadius: 10 }} />
      <ImageField label="Hero image" value={value.heroImage} disabled={disabled} onUploadState={onUploadState}
        onChange={image => update('heroImage', image)} />
      <Choices label="Hero button destination" value={value.heroDestination} disabled={disabled}
        options={ [['home-milk', 'Milk section on Home'], ['milk', 'Milk in the farm shop'], ['shop', 'Farm shop'], ['plans', 'Milk plans'], ['trial', 'Trial']] }
        onChange={destination => update('heroDestination', destination)} />
    </> : null}
  </View>);
}

function CollectionFields({ value, setValue, saved, section, disabled }) {
  const [index, setIndex] = useState(null);
  const item = value[index];
  const slots = section === 'slots';
  const noun = slots ? 'delivery window' : 'milk plan';
  const maximum = slots ? 24 : 26;
  const update = (key, next) => setValue(items => items.map((row, position) => position === index ? { ...row, [key]: next } : row));
  const fields = slots
    ? [['start', 'From (HH:MM)', 5], ['end', 'Until (HH:MM)', 5]]
    : [['days', 'Duration in calendar days', 3, 'number-pad'], ['schedule', 'Schedule description (optional)', 90],
      ['pricePerLitre', 'Plan price per litre (₹, optional)', 12, 'decimal-pad']];
  const savedItem = saved[index];

  return <View style={styles.panel}>
    {value.map((item, position) => <StoreButton key={position}
      label={`${item.name || `New ${noun}`}${!item.active ? ' (unavailable)' : !slots && item.listed === false ? ' (unlisted)' : ''}`}
      tone={position === index ? 'primary' : 'light'} disabled={disabled} icon="create-outline" onPress={() => setIndex(position)} />)}
    <StoreButton label={`Add ${noun}`} tone="light" disabled={disabled || value.length >= maximum} onPress={() => {
      const entry = slots ? { start: '08:30', end: '09:30' } : { days: '', schedule: '', frequency: 'daily', listed: true };
      setIndex(value.length);
      setValue(items => [...items, { name: '', id: '', active: true, ...entry }]);
    }} />
    {item ? <View style={styles.record}>
      <Input label="Name" value={item.name} onChangeText={next => update('name', next)} maxLength={60} readOnly={disabled} />
      <Input label="ID (letters, numbers, hyphens)" value={item.id} onChangeText={next => update('id', next)}
        maxLength={100} readOnly={disabled || Boolean(savedItem)} />
      {!slots ? <Choices label="Delivery frequency" options={frequencies} value={item.frequency}
        disabled={disabled} onChange={next => update('frequency', next)} /> : null}
      {fields.map(([key, label, maxLength, keyboardType]) => <Input key={key} label={label}
        value={String(item[key] ?? '')} onChangeText={next => update(key, next)} maxLength={maxLength} keyboardType={keyboardType}
        readOnly={disabled} />)}
      {!slots && item.frequency !== 'daily' ? <Text style={styles.muted}>Use a duration in whole weeks.</Text> : null}
      <Toggle label="Available for new bookings" value={item.active} disabled={disabled} onChange={next => update('active', next)} />
      {!slots ? <Toggle label="Show in the Plans tab" value={item.listed} disabled={disabled}
        onChange={next => update('listed', next)} /> : null}
      {!savedItem ? <StoreButton label={`Remove unsaved ${noun}`} tone="light" disabled={disabled} onPress={() => {
        setValue(items => items.filter((_, position) => position !== index));
        setIndex(null);
      }} /> : null}
    </View> : null}
  </View>;
}

export default function StoreSettingsEditor({ section }) {
  const [saved, setSaved] = useState(null);
  const [value, setValue] = useState(null);
  const [fetchError, setFetchError] = useState('');
  const [reload, setReload] = useState(0);
  const [uploads, setUploads] = useState(0);
  const { run, busy, feedback } = useAdminAction();
  const disabled = busy || uploads > 0;
  const update = (key, next) => setValue(current => ({ ...current, [key]: next }));

  useEffect(() => {
    const controller = new AbortController();
    api.getAdminRecords('settings/' + section, {}, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setSaved(result);
        setValue(result.value);
        setFetchError('');
      }
    }).catch(error => { if (!controller.signal.aborted) setFetchError(error.message); });
    return () => controller.abort();
  }, [section, reload]);

  return <View style={styles.stack}>
    <SectionHeading title={title[section]} detail={description[section]} />
    <Feedback message={fetchError} failure />
    {value === null && !fetchError ? <ActivityIndicator color={Colors.primary} /> : null}
    {value !== null && section === 'home' ? <HomeFields value={value} update={update} disabled={disabled}
      onUploadState={delta => setUploads(count => count + delta)} /> : null}
    {value !== null && ['slots', 'plans'].includes(section) ? <CollectionFields value={value} setValue={setValue}
      saved={saved.value} section={section} disabled={disabled} /> : null}
    {value !== null && section === 'referral' ? <View style={styles.panel}>
      <Input label="Coins per qualifying delivery" keyboardType="number-pad" maxLength={4}
        value={String(value.amount)} onChangeText={next => update('amount', next)} readOnly={disabled} />
      <Input label="Reward window (days)" keyboardType="number-pad" maxLength={2}
        value={String(value.days)} onChangeText={next => update('days', next)} readOnly={disabled} />
      <Text style={styles.muted}>Enter 0 coins to pause referral rewards.</Text>
    </View> : null}
    {value !== null && section === 'pricing' ? <View style={styles.panel}>
      {coinLimits.map(([key, label]) => <Input key={key} label={label} keyboardType="number-pad" maxLength={7}
        value={String(value[key])} onChangeText={next => update(key, next)} readOnly={disabled} />)}
    </View> : null}
    <Feedback {...feedback} />
    <View style={styles.actions}>
      {value !== null ? <StoreButton label="Save changes" tone="gold" disabled={disabled || value === saved.value}
        onPress={() => run(async () => {
          const result = await api.saveStoreSettings(section, { revision: saved.revision, value });
          setSaved(result);
          setValue(result.value);
          return 'Changes saved.';
        })} /> : null}
      <StoreButton label="Reload saved settings" tone="light" disabled={disabled}
        onPress={() => setReload(current => current + 1)} />
    </View>
  </View>;
}

export function PasswordEditor({ customerId, onDone }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const { busy, feedback, run } = useAdminAction();

  return <View style={styles.panel}>
    <SectionHeading title={customerId ? 'Set a new customer password' : 'Change your admin password'} />
    {customerId ? null : <Input label="Current password" secureTextEntry autoComplete="current-password" maxLength={128}
      value={currentPassword} onChangeText={setCurrentPassword} readOnly={busy} />}
    <Input label="New password" secureTextEntry autoComplete="new-password" maxLength={128}
      value={password} onChangeText={setPassword} readOnly={busy} />
    <Input label="Confirm new password" secureTextEntry autoComplete="new-password" maxLength={128}
      value={confirmation} onChangeText={setConfirmation} readOnly={busy} />
    <Feedback {...feedback} />
    <View style={styles.actions}>
      {onDone ? <StoreButton label="Cancel" tone="light" disabled={busy} onPress={onDone} /> : null}
      <StoreButton label="Save new password" tone="gold" disabled={busy || !password || !confirmation || (!customerId && !currentPassword)}
        onPress={() => run(async () => {
          if (password !== confirmation) throw new Error('The passwords must match.');
          const path = customerId ? `customers/${encodeURIComponent(customerId)}/password` : 'password';
          await api.writeAdminRecord(path, { password, currentPassword });
          setPassword('');
          setConfirmation('');
          setCurrentPassword('');
          return 'Password updated.';
        })} />
    </View>
  </View>;
}
