import { Platform, StyleSheet, TextInput } from 'react-native';
import { Colors } from '../theme/colors';

// Composite fields apply the surface to the row that holds the input and its buttons.
export const fieldSurface = {
  backgroundColor: Colors.white,
  borderColor: '#7A8678',
  borderWidth: 1,
};

export default function FormInput({ embedded = false, style, ...props }) {
  return <TextInput
    cursorColor={Colors.primary}
    placeholderTextColor={Colors.textMuted}
    underlineColorAndroid="transparent"
    {...props}
    style={[!embedded && styles.surface, styles.text, style]}
  />;
}

const styles = StyleSheet.create({
  surface: fieldSurface,
  text: { color: Colors.textPrimary, ...Platform.select({ web: { colorScheme: 'light' } }) },
});
