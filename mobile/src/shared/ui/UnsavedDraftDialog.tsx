import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/src/core/theme/tokens';

type UnsavedDraftDialogProps = {
  visible: boolean;
  description: string;
  error?: string | null;
  saving?: boolean;
  saveLabel?: string;
  onStay: () => void;
  onDiscard: () => void;
  onSave: () => void;
};

export function UnsavedDraftDialog({
  visible,
  description,
  error,
  saving = false,
  saveLabel = 'Lưu nháp',
  onStay,
  onDiscard,
  onSave,
}: UnsavedDraftDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert">
          <View style={styles.iconHalo}>
            <MaterialIcons name="save-as" size={23} color={colors.primary} />
          </View>
          <Text style={styles.eyebrow}>PHIẾU CHƯA HOÀN TẤT</Text>
          <Text style={styles.title}>Bạn muốn xử lý phiếu này thế nào?</Text>
          <ScrollView style={styles.descriptionScroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.description}>{description}</Text>
          </ScrollView>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable
              disabled={saving}
              onPress={onStay}
              accessibilityRole="button"
              android_ripple={{ color: colors.primaryFixed }}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, saving && styles.disabled]}
            >
              <Text style={styles.secondaryText}>Ở lại</Text>
            </Pressable>
            <Pressable
              disabled={saving}
              onPress={onDiscard}
              accessibilityRole="button"
              android_ripple={{ color: colors.errorContainer }}
              style={({ pressed }) => [styles.secondaryButton, styles.discardButton, pressed && styles.pressed, saving && styles.disabled]}
            >
              <Text style={[styles.secondaryText, styles.discardText]}>Thoát không lưu</Text>
            </Pressable>
            <Pressable
              disabled={saving}
              onPress={onSave}
              accessibilityRole="button"
              android_ripple={{ color: colors.primaryFixed }}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, saving && styles.disabled]}
            >
              <MaterialIcons name={saving ? 'hourglass-top' : 'save'} size={18} color={colors.onPrimary} />
              <Text style={styles.primaryText}>{saving ? 'Đang lưu nháp...' : saveLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.spaceLg, backgroundColor: colors.modalOverlay },
  card: { width: '100%', maxWidth: 400, maxHeight: '90%', padding: spacing.spaceLg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surface, gap: spacing.spaceSm, elevation: 12 },
  iconHalo: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.spaceXs },
  eyebrow: { ...typography.labelSm, color: colors.secondary, letterSpacing: 0.6 },
  title: { ...typography.headlineSm, color: colors.deepAmberStrong },
  descriptionScroll: { flexShrink: 1, maxHeight: 220 },
  description: { ...typography.bodySm, color: colors.onSurfaceVariant, lineHeight: 21 },
  error: { ...typography.bodySm, color: colors.error, backgroundColor: colors.errorContainer, padding: spacing.spaceSm, borderRadius: radius.default },
  actions: { gap: spacing.spaceSm, marginTop: spacing.spaceSm },
  secondaryButton: { minHeight: 46, paddingHorizontal: spacing.spaceMd, borderRadius: radius.full, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceContainerLowest, overflow: 'hidden' },
  discardButton: { borderColor: colors.errorContainer },
  primaryButton: { minHeight: 48, paddingHorizontal: spacing.spaceMd, borderRadius: radius.full, borderWidth: 1, borderColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.spaceSm, backgroundColor: colors.primary, elevation: 2 },
  secondaryText: { ...typography.labelLg, color: colors.onSurfaceVariant },
  discardText: { color: colors.error },
  primaryText: { ...typography.labelLg, color: colors.onPrimary },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.55 },
});
