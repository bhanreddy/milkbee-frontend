import React, { createContext, useContext, useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { homeFonts, HomeColors as C, HomeFontsReady, useHomeType } from '../theme/homeDesign';
import { listKey, modeKey, shoppingMode, readList } from '../utils/family';

// This catalog is packaged with the app. No remote images, customer profile,
// user reviews, location services or checkout requests are needed in this mode.
const products = [
  ['cow', 'Classic cow milk', require('../../public/assets/milk-classic-cow.jpg')],
  ['buffalo', 'Buffalo milk', require('../../public/assets/milk-buffalo.jpg')],
  ['a2', 'A2 Gir cow milk', require('../../public/assets/milk-a2-cow.jpg')],
  ['curd', 'Set curd', require('../../public/assets/market-curd.jpg')],
  ['paneer', 'Paneer', require('../../public/assets/market-paneer.jpg')],
  ['ghee', 'Ghee', require('../../public/assets/market-ghee.jpg')],
  ['honey', 'Honey', require('../../public/assets/market-honey.jpg')]
];

const SwitchMode = createContext(null);
export const useFamilyMode = () => useContext(SwitchMode);

function Button({ label, onPress, quiet = false }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [s.action, quiet && s.quiet, pressed && s.pressed]}>
    <Text style={[type.strong, s.actionText, quiet && s.dark]}>{label}</Text>
  </Pressable>;
}

function Gate({ adult, change, cancel }) {
  const type = useHomeType();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [a] = useState(() => Math.floor(Math.random() * 70) + 21);
  const [b] = useState(() => Math.floor(Math.random() * 6) + 4);
  const submit = () => {
    if (adult && Number(value) !== a * b) {
      setError('Please ask a parent or guardian to complete this step.');
      return;
    }
    const mode = adult ? 'adult' : shoppingMode(value);
    if (!mode) return setError('Enter your age in whole years.');
    setValue('');
    change(mode);
  };
  return <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView contentContainerStyle={[s.content, s.center]} keyboardShouldPersistTaps="handled">
      <Image style={s.logo} source={require('../../assets/milkbee-icon.png')} accessibilityLabel="MilkBee" />
      <Text style={[s.title, type.display]}>{adult ? 'For a parent or guardian' : 'How old are you?'}</Text>
      <Text style={[s.copy, type.body]}>{adult
        ? 'Only an adult can switch to ordering and sign in. To continue, multiply ' + a + ' by ' + b + '.'
        : 'Enter your age in years to get started. MilkBee remembers your shopping mode on this device. Your age stays private and is discarded.'}</Text>
      <TextInput accessibilityLabel={adult ? 'Answer' : 'Age in years'} value={value}
        autoComplete="off" maxLength={3} keyboardType="number-pad" inputMode="numeric"
        placeholder={adult ? 'Answer' : 'Age in years'} placeholderTextColor={C.muted}
        style={[s.input, type.strong]} onChangeText={v => { setValue(v.replace(/\D/g, '')); setError(''); }}
        onSubmitEditing={submit} />
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      <Button label={adult ? 'I am 18 or older. Continue' : 'Continue'} onPress={submit} />
      {adult && <Button label="Back to family list" quiet onPress={cancel} />}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function ShoppingList({ switchMode }) {
  const type = useHomeType();
  const [selected, setSelected] = useState(null);
  const [failed, setFailed] = useState(false);
  const [onlyList, setOnlyList] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(listKey).then(raw => setSelected(readList(raw, products)))
      .catch(() => { setFailed(true); setSelected([]); });
  }, []);
  function save(items) {
    setSelected(items);
    AsyncStorage.setItem(listKey, JSON.stringify(items)).then(() => setFailed(false)).catch(() => setFailed(true));
  }
  if (!selected) return null;
  return <ScrollView contentContainerStyle={s.content}>
    <Text style={[s.eyebrow, type.strong]}>MILKBEE</Text>
    <Text style={[s.title, type.display]}>Family shopping list</Text>
    <Text style={[s.copy, type.body]}>Pick what you need and show your list to an adult. Only this device saves your list. Nothing is ordered.</Text>
    <Button label={onlyList ? 'Browse all products' : 'See my list (' + selected.length + ')'} onPress={() => setOnlyList(!onlyList)} />
    {failed && <Text style={s.error} accessibilityRole="alert">Your list could not be saved on this device.</Text>}
    {onlyList && !selected.length && <Text style={[s.copy, type.body]}>Your list is empty. Browse products to add something.</Text>}
    {products.map(([id, name, image]) => {
      const checked = selected.includes(id);
      if (onlyList && !checked) return null;
      return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={name}
        onPress={() => save(checked ? selected.filter(item => item !== id) : [...selected, id])}
        style={[s.row, checked && s.selected]}>
        <Image source={image} style={s.image} />
        <Text style={[type.strong, s.label]}>{name}</Text>
        <Text style={[s.mark, type.strong]}>{checked ? '✓' : '+'}</Text>
      </Pressable>;
    })}
    {!!selected.length && <Button quiet label="Clear list" onPress={() => save([])} />}
    <Text style={[s.copy, type.body]}>There is no sign-in, public posting or location sharing here. Ask a parent for help with an order.</Text>
    <Button quiet label="Parent or guardian" onPress={switchMode} />
  </ScrollView>;
}

export default function FamilyShopping({ children }) {
  const [fonts] = useFonts(homeFonts);
  const [mode, setMode] = useState('loading');
  const [error, setError] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(modeKey).then(m => setMode(['adult', 'family'].includes(m) ? m : 'ask'))
      .catch(() => setMode('ask'));
  }, []);
  async function change(next) {
    setError(false);
    try {
      await AsyncStorage.setItem(modeKey, next);
      setMode(next);
    } catch {
      setError(true);
      if (next === 'family') setMode('family');
    }
  }
  if (mode === 'adult') return <SwitchMode.Provider value={() => change('family')}>{children}</SwitchMode.Provider>;
  return <HomeFontsReady.Provider value={fonts}>
    <SafeAreaView style={s.page}>
      <StatusBar style="dark" />
      {error && <Text accessibilityRole="alert" style={s.error}>Could not save your shopping mode. Check device storage and try again.</Text>}
      {mode === 'family' ? <ShoppingList switchMode={() => setMode('parent')} /> :
        mode !== 'loading' && <Gate key={mode} adult={mode === 'parent'} change={change} cancel={() => setMode('family')} />}
    </SafeAreaView>
  </HomeFontsReady.Provider>;
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: C.paper },
  content: { flexGrow: 1, width: '100%', maxWidth: 540, alignSelf: 'center', padding: 24, gap: 14 },
  center: { justifyContent: 'center' },
  logo: { width: 90, height: 90, borderRadius: 24, marginBottom: 10 },
  title: { fontSize: 34, lineHeight: 39, color: C.forest },
  eyebrow: { fontSize: 13, letterSpacing: 2, color: C.forest },
  copy: { fontSize: 16, lineHeight: 23, color: C.muted },
  input: { fontSize: 20, padding: 16, marginTop: 8, color: C.ink, backgroundColor: C.card, borderWidth: 1, borderColor: C.muted, borderRadius: 16 },
  error: { color: C.error, padding: 8 },
  action: { padding: 16, alignItems: 'center', borderRadius: 16, backgroundColor: C.forest },
  actionText: { color: C.onForest, fontSize: 17, textAlign: 'center' },
  quiet: { backgroundColor: C.gold },
  dark: { color: C.onGold },
  pressed: { opacity: 0.75 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, borderRadius: 20, backgroundColor: C.card, borderColor: C.line, borderWidth: 1 },
  selected: { backgroundColor: C.sage, borderColor: C.forest },
  image: { width: 62, height: 62, borderRadius: 13 },
  label: { flex: 1, fontSize: 17, color: C.ink },
  mark: { color: C.forest, fontSize: 24, marginRight: 8 }
});
