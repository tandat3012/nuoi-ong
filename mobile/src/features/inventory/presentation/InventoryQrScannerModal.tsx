import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/src/core/theme/tokens';
import { parseInventoryQr, type InventoryQrScan } from '@/src/features/inventory/inventory-qr';
import { Icon } from '@/src/shared/ui/MobileShell';

export default function InventoryQrScannerModal({
  visible,
  title = 'Quét nhanh QR',
  processing = false,
  onClose,
  onScan,
}: {
  visible: boolean;
  title?: string;
  processing?: boolean;
  onClose: () => void;
  onScan: (scan: InventoryQrScan) => void | Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualValue, setManualValue] = useState('');
  const [cameraLocked, setCameraLocked] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      setManualValue('');
      setCameraLocked(false);
      busyRef.current = false;
      return;
    }
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission, visible]);

  async function submit(rawValue: string) {
    if (busyRef.current || processing) return;
    const scan = parseInventoryQr(rawValue);
    if (scan.kind === 'empty') return;
    busyRef.current = true;
    setCameraLocked(true);
    setManualValue(rawValue.trim());
    try {
      await onScan(scan);
    } finally {
      busyRef.current = false;
      setCameraLocked(false);
    }
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    void submit(result.data);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.spaceLg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng quét QR" style={styles.close}>
              <Icon name="close" size={20} color={colors.onSurfaceVariant} />
            </Pressable>
          </View>
          <View style={styles.cameraFrame}>
            {permission?.granted ? (
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={cameraLocked || processing ? undefined : handleBarcodeScanned}
              />
            ) : (
              <View style={styles.permissionPanel}>
                <Icon name="photo-camera" size={28} color={colors.onSurfaceVariant} />
                <Text style={styles.permissionText}>{permission?.canAskAgain === false ? 'Hãy cấp quyền camera trong Cài đặt điện thoại.' : 'Cần quyền camera để quét mã QR.'}</Text>
                <Pressable onPress={() => void requestPermission()} style={styles.permissionButton}>
                  <Text style={styles.permissionButtonText}>{permission?.canAskAgain === false ? 'Mở cài đặt quyền' : 'Cấp quyền camera'}</Text>
                </Pressable>
              </View>
            )}
          </View>
          <View style={styles.manualRow}>
            <TextInput
              value={manualValue}
              onChangeText={setManualValue}
              placeholder="Hoặc dán link / mã QR..."
              placeholderTextColor={colors.onSurfaceVariant}
              autoCapitalize="none"
              style={styles.manualInput}
            />
            <Pressable disabled={processing || cameraLocked} onPress={() => void submit(manualValue)} style={[styles.lookupButton, (processing || cameraLocked) && styles.disabled]}>
              {processing ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={styles.lookupText}>Tra cứu</Text>}
            </Pressable>
          </View>
          <Text style={styles.hint}>Mã QR được tra cứu trong trang trại đang chọn.</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: { padding: spacing.spaceMd, gap: spacing.spaceMd, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surfaceContainerLowest },
  header: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.spaceSm },
  title: { ...typography.headlineSm, color: colors.deepAmber, flex: 1 },
  close: { width: 38, height: 38, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceContainer },
  cameraFrame: { height: 240, overflow: 'hidden', borderRadius: radius.default, backgroundColor: colors.surfaceContainer },
  camera: { flex: 1 },
  permissionPanel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.spaceSm, padding: spacing.spaceMd },
  permissionText: { ...typography.bodySm, color: colors.onSurfaceVariant, textAlign: 'center' },
  permissionButton: { minHeight: 40, paddingHorizontal: spacing.spaceMd, borderRadius: radius.full, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  permissionButtonText: { ...typography.labelMd, color: colors.primary },
  manualRow: { minHeight: 44, flexDirection: 'row', gap: spacing.spaceSm },
  manualInput: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: spacing.spaceMd, borderRadius: radius.default, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainerLow, color: colors.onSurface, ...typography.bodySm },
  lookupButton: { minWidth: 76, paddingHorizontal: spacing.spaceMd, borderRadius: radius.default, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  lookupText: { ...typography.labelMd, color: colors.onPrimary },
  disabled: { opacity: 0.55 },
  hint: { ...typography.labelSm, color: colors.onSurfaceVariant },
});
