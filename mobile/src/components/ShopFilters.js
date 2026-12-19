import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeColors, useHomeType } from '../theme/homeDesign';

export const shopFilters = [['all', 'Any availability'], ['in_stock', 'In stock'], ['coming_soon', 'Coming soon'], ['sold_out', 'Sold out']];
export const shopSorts = [['featured', 'Featured'], ['price', 'Price low to high'], ['price_desc', 'Price high to low'], ['rating', 'Top rated']];
export const shopDepartments = [['all', 'All'], ['milk', 'Milk'], ['pantry', 'Pantry']];
const defaultShopFilters = { category: '', sort: 'featured', filter: 'all' };

export function ShopButton({ title, onPress, quiet = false, disabled = false, label = title, selected, icon, style }) {
  const type = useHomeType();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} aria-pressed={selected}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, quiet && styles.quiet, style, (disabled || pressed) && styles.dimmed]}>
    {icon ? <Ionicons name={icon} size={17} color={quiet ? HomeColors.forest : HomeColors.onForest} /> : null}
    <Text style={[styles.buttonText, type.strong, quiet && styles.quietText]}>{title}</Text>
  </Pressable>;
}

function ChoiceGroup({ title, options, value, onChange }) {
  const type = useHomeType();
  return <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.group}>
    <Text accessibilityRole="header" style={[styles.groupTitle, type.display]}>{title}</Text>
    <View style={styles.choices}>
      {options.map(([id, label]) => {
        const checked = id === value;
        return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked }} aria-checked={checked}
          onPress={() => onChange(id)}
          style={({ pressed }) => [styles.choice, checked && styles.checked, pressed && styles.dimmed]}>
          <Text style={[styles.choiceText, checked ? type.strong : type.body]}>{label}</Text>
          {checked ? <Ionicons name="checkmark" size={15} color={HomeColors.forest} /> : null}
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function ShopFilters({ draft, categories, motion, wide, onChange, onApply, onClose }) {
  const type = useHomeType();
  const insets = useSafeAreaInsets();
  return <Modal visible transparent animationType={motion ? 'fade' : 'none'} onRequestClose={onClose} aria-label="Shop filters">
    <View style={[styles.backdrop, wide && styles.center, { paddingTop: Math.max(12, insets.top) }]}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, wide && styles.sheetWide, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={[styles.title, type.display]}>Shop filters</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} style={styles.close}>
            <Ionicons name="close" color={HomeColors.ink} size={22} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.filterContent}>
          <ChoiceGroup title="Category" value={draft.category}
            options={ [['', 'All categories'], ...categories.map(item => [item.id, item.name])] }
            onChange={category => onChange({ ...draft, category })} />
          <ChoiceGroup title="Availability" value={draft.filter} options={shopFilters}
            onChange={filter => onChange({ ...draft, filter })} />
          <ChoiceGroup title="Sort by" value={draft.sort} options={shopSorts}
            onChange={sort => onChange({ ...draft, sort })} />
        </ScrollView>
        <View style={styles.footer}>
          <ShopButton title="Reset" quiet onPress={() => onChange(defaultShopFilters)} />
          <ShopButton title="Apply filters" icon="checkmark" onPress={onApply} style={styles.apply} />
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 13, paddingVertical: 8, minHeight: 44, minWidth: 44, borderRadius: 10,
    backgroundColor: HomeColors.forest, borderWidth: 1, borderColor: HomeColors.forest,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  buttonText: { color: HomeColors.onForest, fontSize: 13, textAlign: 'center', flexShrink: 1 },
  quiet: { backgroundColor: HomeColors.card, borderColor: HomeColors.line },
  quietText: { color: HomeColors.forest },
  dimmed: { opacity: 0.63 },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: HomeColors.scrim },
  center: { justifyContent: 'center', paddingBottom: 14, paddingHorizontal: 16 },
  sheet: { width: '100%', maxWidth: 545, maxHeight: '92%', borderTopLeftRadius: 23, borderTopRightRadius: 23,
    backgroundColor: HomeColors.paper, paddingHorizontal: 17, paddingTop: 9 },
  sheetWide: { borderRadius: 23 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  title: { color: HomeColors.ink, fontSize: 27, letterSpacing: -0.9 },
  filterContent: { gap: 18, paddingTop: 6, paddingBottom: 14 },
  group: { gap: 6 },
  groupTitle: { color: HomeColors.ink, fontSize: 17 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1,
    borderRadius: 9, borderColor: HomeColors.line, backgroundColor: HomeColors.card, paddingVertical: 8, paddingHorizontal: 11 },
  checked: { backgroundColor: HomeColors.sage, borderColor: HomeColors.forest },
  choiceText: { color: HomeColors.ink, flexShrink: 1, fontSize: 13 },
  footer: { flexDirection: 'row', gap: 8, borderTopWidth: 1, borderColor: HomeColors.line, paddingTop: 10 },
  apply: { flex: 1 }
});
