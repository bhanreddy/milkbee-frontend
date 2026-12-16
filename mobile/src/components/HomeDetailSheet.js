import React from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeColors, useHomeType } from '../theme/homeDesign';
import { motionRange, useEntrance } from '../utils/homeMotion';
import { Photo } from './Storefront';

export default function HomeDetailSheet({ title, detail, photo, price, wide, motion, onClose, children }) {
  const insets = useSafeAreaInsets();
  const type = useHomeType();
  const progress = useEntrance(motion, 370);
  return <Modal visible transparent animationType="none" onRequestClose={onClose} aria-label={title}>
    <View style={[styles.frame, wide && styles.frameWide, { paddingTop: insets.top + 16 }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, styles.scrim, { opacity: progress }]} />
      <Pressable accessible={false} style={StyleSheet.absoluteFillObject} onPress={onClose} />
      <Animated.View accessibilityViewIsModal style={[styles.sheet, wide && styles.sheetWide, {
        opacity: motionRange(progress, 0.3, 1),
        transform: [{ translateY: motionRange(progress, 30, 0) }]
      }]}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
          {photo ? <Photo uri={photo} style={styles.photo} /> : null}
          <View style={[styles.copy, { paddingBottom: Math.max(insets.bottom + 8, 18) }]}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={[styles.title, type.display]}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close details" onPress={onClose} style={styles.close}>
                <Ionicons name="close" size={23} color={HomeColors.ink} />
              </Pressable>
            </View>
            {detail ? <Text style={[styles.detail, type.body]}>{detail}</Text> : null}
            {price ? <Text style={[styles.price, type.strong]}>{price}</Text> : null}
            {children}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  frameWide: { justifyContent: 'center', paddingBottom: 16 },
  scrim: { backgroundColor: HomeColors.scrim },
  sheet: { backgroundColor: HomeColors.card, width: '100%', maxWidth: 455, maxHeight: '92%',
    borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  sheetWide: { borderRadius: 22, width: '92%' },
  photo: { height: 155, backgroundColor: HomeColors.sage },
  copy: { padding: 18, gap: 10 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5 },
  title: { color: HomeColors.ink, flex: 1, fontSize: 26, letterSpacing: -0.7 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  detail: { color: HomeColors.muted, fontSize: 14, lineHeight: 20 },
  price: { color: HomeColors.forest, fontSize: 17 }
});
