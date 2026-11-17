import { Alert, Platform } from 'react-native';

/**
 * Destructive-action confirmation that actually works in the browser.
 *
 * `Alert.alert` is a no-op under react-native-web: it logs and returns, so the
 * button callbacks never run and a delete would silently do nothing. Web falls
 * back to window.confirm; native keeps the original Alert sheet.
 */
export const confirmDestructive = (
  title: string,
  message: string,
  onConfirm: () => void,
  confirmLabel = 'Delete'
): void => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
};
