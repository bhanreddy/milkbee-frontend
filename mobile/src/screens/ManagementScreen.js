import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { deliveryLabel, money } from '../components/Storefront';
import { AdminButton as StoreButton, AdminHeading as SectionHeading, AdminBadge, AdminEmpty, AdminLoading, AdminNotice, AdminPage, useAdminLayout } from '../components/AdminUI';
import { Feedback, Input, Pager, RecordButton, Search, styles, useAdminAction } from '../components/ManagementControls';
import Inventory from '../components/Inventory';
import DemoManagement from '../components/DemoManagement';
import { Choices } from '../components/InventoryFields';
import { useDeliveryWindows } from '../components/DeliveryWindows';
import StoreSettingsEditor, { PasswordEditor } from '../components/StoreSettingsEditor';
import { deliveryDate } from '../utils/dates';

const pageSize = 12;
const profileFields = [
  ['name', 'Name'], ['phone', 'Mobile number'], ['address', 'Street address'],
  ['landmark', 'Landmark'], ['city', 'City'], ['pincode', 'PIN code'],
];
const labFields = [
  ['batchId', 'Batch ID'], ['date', 'Sample date (YYYY-MM-DD)'], ['milkingTime', 'Milking time'],
  ['farmLocation', 'Farm location'], ['chillerTemp', 'Chiller temperature'], ['nablAccreditation', 'NABL accreditation'],
  ['fssaiLicense', 'FSSAI license'], ['technologist', 'Technologist'], ['status', 'Report status'],
];

const packages = [['glass', 'Returnable glass bottle'], ['pouch', 'Pouch']];
const reportParameters = [['test', 'Test name'], ['value', 'Measured value'], ['result', 'Result'], ['benchmark', 'Benchmark']];

function Customers() {
  const { contentWidth } = useAdminLayout();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const listKey = JSON.stringify([page, query, revision]);
  const { data: list, error: listError } = response?.key === listKey ? response : {};
  const [detail, setDetail] = useState(null);
  const [draft, setDraft] = useState({});
  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('');
  const [cancel, setCancel] = useState(null);
  const [booking, setBooking] = useState(null);
  const [resetPassword, setResetPassword] = useState(false);
  const windows = useDeliveryWindows(draft.deliverySlot);
  const slotOptions = windows.slots.map(slot => [slot.id, `${slot.name} · ${slot.window}`]);
  const [bookingPage, setBookingPage] = useState(1);
  const { busy, feedback, run } = useAdminAction();
  const id = detail?.customer.id;

  useEffect(() => {
    const controller = new AbortController();
    api.getAdminRecords('customers', { q: query, page, limit: pageSize }, controller.signal).then(result => {
      if (!controller.signal.aborted) setResponse({ key: listKey, data: result });
    }).catch(error => {
      if (!controller.signal.aborted) setResponse({ key: listKey, error: error.message });
    });
    return () => controller.abort();
  }, [page, query, listKey]);

  async function read(id, currentPage = 1) {
    const result = await api.getAdminRecords('customers/' + encodeURIComponent(id), { page: currentPage, limit: pageSize });
    setDetail(result);
    setBookingPage(currentPage);
    return result;
  }

  function open(customer) {
    run(async () => {
      const result = await read(customer.id);
      setDraft(result.customer);
      setCoinAmount('');
      setCoinReason('');
      setCancel(null);
      setBooking(null);
      setResetPassword(false);
    });
  }

  return <View style={styles.stack}>
    <Feedback {...feedback} />
    {detail ? <>
      <StoreButton label="Back to customers" tone="light" disabled={busy} onPress={() => setDetail(null)} />
      <View style={styles.panel}>
        <SectionHeading title={detail.customer.name} detail={detail.customer.email} />
        <View style={contentWidth >= 680 ? styles.formGrid : styles.formStack}>
          {profileFields.map(([key, label]) => <View key={key} style={contentWidth >= 680 && styles.formColumn}>
            <Input label={label} value={draft[key] ?? ''}
              onChangeText={value => setDraft(current => ({ ...current, [key]: value }))} readOnly={busy}
              keyboardType={key === 'phone' ? 'phone-pad' : key === 'pincode' ? 'number-pad' : undefined} />
          </View>)}
        </View>
        <Choices label="Delivery window" options={slotOptions} value={windows.selected?.id} disabled={busy || !slotOptions.length}
          onChange={deliverySlot => setDraft(current => ({ ...current, deliverySlot }))} />
        <Choices label="Packaging" options={packages} value={draft.bottlePref || 'glass'} disabled={busy}
          onChange={bottlePref => setDraft(current => ({ ...current, bottlePref }))} />
        <Feedback message={windows.error} failure />
        <View style={styles.split}>
          <Text style={styles.heading}>Silent drop</Text>
          <Switch accessibilityLabel="Silent drop" disabled={busy} value={draft.silentDrop}
            onValueChange={value => setDraft(current => ({ ...current, silentDrop: value }))} />
        </View>
        <StoreButton label="Save delivery details" disabled={busy || !windows.selected || !!windows.error} onPress={() => run(async () => {
          const data = Object.fromEntries(profileFields.map(([key]) => [key, draft[key] ?? '']));
          const result = await api.writeAdminRecord('customers/' + id, { ...data, deliverySlot: windows.selected.id, bottlePref: draft.bottlePref || 'glass', silentDrop: draft.silentDrop });
          setDraft(result.customer);
          setRevision(value => value + 1);
          await read(id, bookingPage);
          return 'Delivery details saved.';
        })} />
      </View>

      {detail.customer.role === 'customer' ? resetPassword
        ? <PasswordEditor customerId={id} onDone={() => setResetPassword(false)} />
        : <StoreButton label="Reset customer password" tone="light" disabled={busy} onPress={() => setResetPassword(true)} />
        : null}

      <View style={styles.panel}>
        <SectionHeading title="Gold Coins" detail={`${detail.balance} coins available`} />
        {detail.ledger.slice(0, 5).map(row => <Text key={row.id} style={styles.muted}>{row.amount > 0 ? '+' : ''}{row.amount} · {row.reason}</Text>)}
        <Input label="Coin adjustment (use a minus sign to deduct)" value={coinAmount} onChangeText={setCoinAmount} readOnly={busy} maxLength={7} />
        <Input label="Adjustment reason" value={coinReason} onChangeText={setCoinReason} readOnly={busy} maxLength={240} />
        <StoreButton label="Apply coin adjustment" tone="gold" disabled={busy || !coinAmount.trim() || !coinReason.trim()} onPress={() => run(async () => {
          await api.adjustAdminCoins(id, { amount: coinAmount, reason: coinReason });
          setCoinAmount('');
          setCoinReason('');
          await read(id, bookingPage);
          return 'Coin adjustment saved.';
        })} />
      </View>

      <View style={styles.panel}>
        <SectionHeading title="Orders" />
        {detail.orders.length ? detail.orders.map(order => <View key={order.id} style={styles.record}>
          <Text style={styles.heading}>{order.productName || order.id}</Text>
          <Text style={styles.muted}>{order.id} · {deliveryLabel(order.date)} · {money(order.total)} · {order.status}</Text>
          {cancel?.id === order.id ? <>
            <Input label="Cancellation reason" value={cancel.reason} onChangeText={reason => setCancel({ id: order.id, reason })} maxLength={240} readOnly={busy} />
            <View style={styles.actions}>
              <StoreButton label="Keep order" tone="light" disabled={busy} onPress={() => setCancel(null)} />
              <StoreButton label="Confirm cancellation" disabled={busy || !cancel.reason.trim()} onPress={() => run(async () => {
                await api.writeAdminRecord('orders/' + encodeURIComponent(order.id) + '/cancel', { reason: cancel.reason }, 'POST');
                setCancel(null);
                await read(id, bookingPage);
                return 'Order cancelled.';
              })} />
            </View>
          </> : !order.codCollected && !['delivered', 'cancelled'].includes(order.status) ? <StoreButton label="Cancel order" tone="light"
            disabled={busy} onPress={() => setCancel({ id: order.id, reason: '' })} /> : null}
        </View>) : <Text style={styles.muted}>No orders on this page.</Text>}
      </View>

      <View style={styles.panel}>
        <SectionHeading title="Subscriptions" />
        {detail.subscriptions.length ? detail.subscriptions.map(item => <View key={item.id} style={styles.record}>
          <Text style={styles.heading}>{item.productName || item.planName || item.plan}</Text>
          <Text style={styles.muted}>{item.planName} · {item.quantity} L · {item.displayStatus || item.status}</Text>
          {booking?.id === item.id ? <>
            <Choices label="Delivery window" options={slotOptions} value={booking.deliverySlot} disabled={busy}
              onChange={deliverySlot => setBooking(current => ({ ...current, deliverySlot }))} />
            <Choices label="Packaging" options={packages} value={booking.bottlePref} disabled={busy}
              onChange={bottlePref => setBooking(current => ({ ...current, bottlePref }))} />
            <View style={styles.actions}>
              <StoreButton label="Cancel edit" tone="light" disabled={busy} onPress={() => setBooking(null)} />
              <StoreButton label="Save subscription" disabled={busy || !booking.deliverySlot} onPress={() => run(async () => {
                const { id, deliverySlot, bottlePref } = booking;
                await api.writeAdminRecord('subscriptions/' + encodeURIComponent(id), { deliverySlot, bottlePref });
                setBooking(null);
                await read(detail.customer.id, bookingPage);
                return 'Subscription saved.';
              })} />
            </View>
          </> : item.canPause && item.startDate > deliveryDate(0) ? <StoreButton label="Edit subscription" tone="light"
            disabled={busy || !windows.selected} onPress={() => setBooking({
              id: item.id, deliverySlot: slotOptions.some(([slot]) => slot === item.deliverySlot) ? item.deliverySlot : windows.selected.id,
              bottlePref: item.bottlePref || 'glass'
            })} /> : null}
          {item.canPause ? <StoreButton label={item.status === 'paused' ? 'Resume plan' : 'Pause plan'} tone="light" disabled={busy} onPress={() => run(async () => {
            const status = item.status === 'paused' ? 'active' : 'paused';
            await api.writeAdminRecord('subscriptions/' + encodeURIComponent(item.id), { status });
            await read(id, bookingPage);
            return status === 'paused' ? 'Subscription paused.' : 'Subscription resumed.';
          })} /> : null}
        </View>) : <Text style={styles.muted}>No subscriptions on this page.</Text>}
        <Pager page={bookingPage} hasMore={detail.hasMore} disabled={busy} onChange={next => run(async () => { await read(id, next); })} />
      </View>
    </> : <>
      <Search label="Search by name, email or phone" text={search} setText={setSearch} onSearch={() => {
        setPage(1);
        setQuery(search.trim());
        setRevision(value => value + 1);
      }} />
      {listError ? <AdminNotice message={listError} onRetry={() => setRevision(value => value + 1)} /> :
        !list ? <AdminLoading label="Loading customers" /> : list.customers.length ?
          <View style={styles.panel}>
            <SectionHeading title="Customer directory" />
            {list.customers.map(customer => <RecordButton key={customer.id} title={customer.name} icon="person-outline"
              detail={customer.email} disabled={busy} onPress={() => open(customer)} />)}
          </View> : <AdminEmpty icon="people-outline" title="No matching customers" detail="Try another name, email address, or phone number." />}
      <Pager page={page} hasMore={list?.hasMore} disabled={busy} onChange={setPage} />
    </>}
  </View>;
}

function LabReports() {
  const { contentWidth } = useAdminLayout();
  const [response, setResponse] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const listKey = `${page}:${revision}`;
  const { data: list, error: listError } = response?.key === listKey ? response : {};
  const [draft, setDraft] = useState(null);
  const [existing, setExisting] = useState(false);
  const { busy, feedback, run } = useAdminAction();

  useEffect(() => {
    const controller = new AbortController();
    api.getAdminRecords('lab-reports', { page, limit: pageSize }, controller.signal).then(result => {
      if (!controller.signal.aborted) setResponse({ key: listKey, data: result });
    }).catch(error => {
      if (!controller.signal.aborted) setResponse({ key: listKey, error: error.message });
    });
    return () => controller.abort();
  }, [page, listKey]);

  return <View style={styles.stack}>
    <Feedback {...feedback} />
    {draft ? <View style={styles.panel}>
      <StoreButton label="Back to reports" tone="light" disabled={busy} onPress={() => setDraft(null)} />
      <View style={contentWidth >= 680 ? styles.formGrid : styles.formStack}>
        {labFields.map(([key, label]) => <View key={key} style={contentWidth >= 680 && styles.formColumn}>
          <Input label={label} value={draft[key] ?? ''} maxLength={180}
            onChangeText={value => setDraft(current => ({ ...current, [key]: value }))} readOnly={busy || (existing && key === 'batchId')} />
        </View>)}
      </View>
      <View style={styles.split}>
        <Text style={styles.heading}>Sample report</Text>
        <Switch accessibilityLabel="Sample report" disabled={busy} value={draft.isSample} onValueChange={value => setDraft(current => ({ ...current, isSample: value }))} />
      </View>
      <Text style={styles.heading}>Lab test results</Text>
      {draft.parameters.map((row, index) => <View key={index} style={styles.record}>
        {reportParameters.map(([key, label]) => <Input key={key} label={label} value={row[key] || ''}
          readOnly={busy} maxLength={160} onChangeText={value => setDraft(current => ({
            ...current, parameters: current.parameters.map((entry, position) => position === index ? { ...entry, [key]: value } : entry)
          }))} />)}
        <StoreButton label="Remove test" tone="light" disabled={busy} onPress={() => setDraft(current => ({
          ...current, parameters: current.parameters.filter((_, position) => position !== index)
        }))} />
      </View>)}
      <StoreButton label="Add test result" tone="light" disabled={busy || draft.parameters.length >= 40}
        onPress={() => setDraft(current => ({ ...current, parameters: [...current.parameters, {}] }))} />
      <StoreButton label="Save report" tone="gold" disabled={busy || !draft.batchId || !draft.date} onPress={() => run(async () => {
        const { report } = await api.writeAdminRecord('lab-reports/' + encodeURIComponent(draft.batchId.trim()), { ...draft, create: !existing });
        setDraft(report);
        setExisting(true);
        setRevision(value => value + 1);
        return 'Batch report saved.';
      })} />
    </View> : <>
      <View style={styles.actions}>
        <StoreButton label="New batch report" icon="add" onPress={() => { setExisting(false); setDraft({ isSample: false, parameters: [] }); }} />
      </View>
      {listError ? <AdminNotice message={listError} onRetry={() => setRevision(value => value + 1)} /> :
        !list ? <AdminLoading label="Loading lab reports" /> : list.reports.length ?
          <View style={styles.panel}>
            <SectionHeading title="Batch records" />
            {list.reports.map(report => <RecordButton key={report.batchId} title={report.batchId} icon="flask-outline"
              detail={report.date ? deliveryLabel(report.date) : undefined} disabled={busy}
              trailing={<AdminBadge label={report.isSample ? 'Sample' : 'Published'} tone={report.isSample ? 'info' : 'success'} />}
              onPress={() => run(async () => {
                const { report: data } = await api.getAdminRecords('lab-reports/' + encodeURIComponent(report.batchId));
                setDraft({ ...data, parameters: data.parameters || [] });
                setExisting(true);
              })} />)}
          </View> : <AdminEmpty icon="flask-outline" title="No batch reports" detail="Add a record when a milk batch is tested." />}
      <Pager page={page} hasMore={list?.hasMore} disabled={busy} onChange={setPage} />
    </>}
  </View>;
}

const pages = {
  Customers: ['Customers', 'Manage delivery details, bookings, subscriptions, and Gold Coins.'],
  Inventory: ['Inventory', 'Manage products, pack stock, categories, and promotions.'],
  'Lab reports': ['Lab reports', 'Review milk quality records and publish batch test results.'],
  home: ['Home screen', 'Update the photos and content customers see on their home screen.'],
  slots: ['Delivery windows', 'Set the windows customers can select at checkout.'],
  plans: ['Milk plans', 'Manage subscription pricing, durations, and availability.'],
  pricing: ['Checkout discounts', 'Set how many Gold Coins customers can redeem at checkout.'],
  referral: ['Referral coins', 'Set the Gold Coin rewards for successful referrals.'],
  password: ['Password', 'Update the password for your administrator account.']
};

export default function ManagementScreen({ section }) {
  const { authStatus } = useAuth();
  const [title, detail] = pages[section];
  const actions = section === 'home' ? <StoreButton label="Manage showcase" href="/admin?section=storefront" tone="light" endIcon="arrow-forward" />
    : section === 'Inventory' ? <StoreButton label="Open shop" href="/shop" tone="light" icon="open-outline" />
      : section === 'plans' ? <StoreButton label="Edit milk and pack prices" href="/inventory" tone="light" endIcon="arrow-forward" /> : null;
  return <AdminPage title={title} detail={detail} actions={actions}>
    {authStatus?.mode === 'demo' ? <DemoManagement section={section} />
      : section === 'Customers' ? <Customers /> : section === 'Inventory' ? <Inventory />
        : section === 'Lab reports' ? <LabReports /> : section === 'password' ? <PasswordEditor />
          : <StoreSettingsEditor section={section} />}
  </AdminPage>;
}
