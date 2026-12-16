import { createContext, useContext } from 'react';
import { StyleSheet } from 'react-native';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';

export const HomeColors = {
  paper: '#FCFBF5',
  ink: '#1D2D23',
  muted: '#566459',
  line: '#DFE1D5',
  forest: '#234433',
  onForest: '#FFF9EB',
  sage: '#E0EAD8',
  gold: '#F5E7BA',
  onGold: '#4D3A19',
  card: '#FFFDF7',
  forestAccent: '#40604F',
  error: '#80383A',
  errorTint: '#F9E9E8',
  scrim: 'rgba(11, 24, 15, 0.57)'
};

export const homeFonts = { BricolageGrotesque_700Bold, InstrumentSans_500Medium, InstrumentSans_700Bold };
export const HomeFontsReady = createContext(false);

const loaded = StyleSheet.create({
  display: { fontFamily: 'BricolageGrotesque_700Bold' },
  body: { fontFamily: 'InstrumentSans_500Medium' },
  strong: { fontFamily: 'InstrumentSans_700Bold' }
});
const fallback = StyleSheet.create({
  display: { fontWeight: '800' },
  body: { fontWeight: '500' },
  strong: { fontWeight: '700' }
});

export function useHomeType() {
  return useContext(HomeFontsReady) ? loaded : fallback;
}
