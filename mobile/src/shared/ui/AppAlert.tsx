import { useEffect, useState } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Alert as NativeAlert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/src/core/theme/tokens';

export type AppAlertButton = {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};

type AlertSpec = { title: string; message?: string; buttons: AppAlertButton[] };
type Listener = (alert: AlertSpec | null) => void;

let currentAlert: AlertSpec | null = null;
const alertQueue: AlertSpec[] = [];
const listeners = new Set<Listener>();

function publish() {
  for (const listener of listeners) listener(currentAlert);
}

function showAppAlert(title: string, message?: string, buttons?: AppAlertButton[]) {
  const spec: AlertSpec = { title, message, buttons: buttons?.length ? buttons : [{ text: 'Đóng', style: 'cancel' }] };
  if (!listeners.size) {
    NativeAlert.alert(title, message, buttons);
    return;
  }
  if (currentAlert) alertQueue.push(spec);
  else currentAlert = spec;
  publish();
}

function dismissAppAlert() {
  currentAlert = alertQueue.shift() ?? null;
  publish();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  listener(currentAlert);
  return () => {
    listeners.delete(listener);
  };
}

export const AppAlert = { alert: showAppAlert };

export function AppAlertHost() {
  const insets = useSafeAreaInsets();
  const [alert, setAlert] = useState<AlertSpec | null>(currentAlert);

  useEffect(() => subscribe(setAlert), []);

  function closeWith(button?: AppAlertButton) {
    dismissAppAlert();
    button?.onPress?.();
  }

  return (
    <Modal
      visible={Boolean(alert)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        const cancel = alert?.buttons.find((button) => button.style === 'cancel');
        if (cancel) closeWith(cancel);
        else closeWith();
      }}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { marginTop: insets.top, marginBottom: insets.bottom }]} accessibilityRole="alert">
          <View style={styles.iconHalo}><MaterialIcons name="info-outline" size={23} color={colors.primary} /></View>
          <Text style={styles.eyebrow}>THÔNG BÁO</Text>
          <Text style={styles.title}>{alert?.title}</Text>
          {alert?.message ? <ScrollView style={styles.messageScroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.message}>{alert.message}</Text>
          </ScrollView> : null}
          <View style={styles.actions}>
            {alert?.buttons.map((button, index) => {
              const primary = button.style !== 'cancel' && button.style !== 'destructive'
                && (alert.buttons.length === 1 || index === alert.buttons.length - 1);
              return (
                <Pressable
                  key={`${button.text ?? 'action'}-${index}`}
                  accessibilityRole="button"
                  onPress={() => closeWith(button)}
                  android_ripple={{ color: primary ? colors.primary : colors.primaryFixed }}
                  style={({ pressed }) => [styles.button, primary ? styles.primaryButton : styles.secondaryButton, button.style === 'destructive' && styles.destructiveButton, pressed && styles.pressed]}
                >
                  {primary ? <MaterialIcons name="check" size={18} color={colors.onPrimary} /> : null}
                  <Text style={[styles.buttonText, primary ? styles.primaryText : styles.secondaryText, button.style === 'destructive' && styles.destructiveText]}>
                    {button.text ?? 'Đóng'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.spaceMd, backgroundColor: '#24170FCC' },
  card: { width: '100%', maxWidth: 440, maxHeight: '90%', padding: spacing.spaceLg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainerLowest, borderWidth: 1, borderColor: colors.outlineVariant, shadowColor: colors.deepAmber, shadowOpacity: 0.2, shadowRadius: 20, elevation: 12 },
  iconHalo: { width: 52, height: 52, borderRadius: radius.full, backgroundColor: colors.honeyChip, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.spaceMd },
  eyebrow: { ...typography.labelSm, color: colors.secondary, letterSpacing: 0.6, marginBottom: spacing.spaceXs },
  title: { ...typography.headlineMd, color: colors.deepAmberStrong, marginBottom: spacing.spaceSm },
  messageScroll: { maxHeight: 260, flexShrink: 1 },
  message: { ...typography.bodyMd, color: colors.onSurfaceVariant, lineHeight: 24 },
  actions: { gap: spacing.spaceSm, marginTop: spacing.spaceLg },
  button: { minHeight: 48, paddingHorizontal: spacing.spaceMd, borderRadius: radius.full, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.spaceSm, overflow: 'hidden' },
  primaryButton: { backgroundColor: colors.primary, borderColor: colors.primary },
  secondaryButton: { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant },
  destructiveButton: { backgroundColor: colors.errorContainer, borderColor: colors.errorContainer },
  buttonText: { ...typography.labelLg, textAlign: 'center' },
  primaryText: { color: colors.onPrimary },
  secondaryText: { color: colors.onSurfaceVariant },
  destructiveText: { color: colors.error },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
});
