import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { AppShell, Card, HoneycombDecor, Icon, PageHeader, Pill, PrimaryButton, SectionTitle } from '@/src/shared/ui/MobileShell';
import { BeeLoader } from '@/src/shared/ui/BeeLoader';
import { colors, radius, spacing, typography } from '@/src/core/theme/tokens';
import NotificationBell from '@/src/features/notifications/presentation/NotificationBell';
import { formatQuantity } from '@/src/shared/format-quantity';
import { useAuthContext } from '@/src/features/auth/context/AuthContext';
import { apiRequest, clearApiCache, isAbortError, MobileApiError } from '@/src/shared/api/client';
import { filterAvailableAssetsForScope, filterPositiveBalancesForScope, getAssetById, getInventoryLot, getItemById, listAssetsPage, listBalancesPage, listMaintenanceRecordsPage, listWarehouses, type AssetDetailRecord, type AvailableAsset, type InventoryBalance, type Item, type MaintenanceRecord, type Warehouse } from '@/src/features/inventory/api';
import { toThumbnailUrl } from '@/src/shared/cloudinary-url';

export default function InventoryDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ itemId?: string; lotId?: string; warehouseId?: string; id?: string }>();
  const { data, currentFarmId, getAccessToken } = useAuthContext();
  const itemId = typeof params.itemId === 'string' ? params.itemId : undefined;
  const routeLotId = typeof params.lotId === 'string' ? params.lotId : typeof params.id === 'string' ? params.id : undefined;
  const routeWarehouseId = typeof params.warehouseId === 'string' ? params.warehouseId : undefined;
  const [item, setItem] = useState<Item | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [balances, setBalances] = useState<InventoryBalance[]>([]);
  const [hasAvailableAsset, setHasAvailableAsset] = useState(false);
  const [assetRows, setAssetRows] = useState<AvailableAsset[]>([]);
  const [assetTotal, setAssetTotal] = useState(0);
  const [assetPage, setAssetPage] = useState(1);
  const [loadingMoreAssets, setLoadingMoreAssets] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<AssetDetailRecord | null>(null);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
  const [maintenanceTotal, setMaintenanceTotal] = useState(0);
  const [assetHolderName, setAssetHolderName] = useState<string | null>(null);
  const [latestAssetActivity, setLatestAssetActivity] = useState<string | null>(null);
  const [assetDetailLoading, setAssetDetailLoading] = useState(false);
  const [assetDetailError, setAssetDetailError] = useState<string | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string | null>(routeWarehouseId || null);
  const [loading, setLoading] = useState(true);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const firstFocus = useRef(true);
  const lotId = item?.trackingMode === 'LOT' ? routeLotId : undefined;

  useFocusEffect(useCallback(() => {
    if (firstFocus.current) firstFocus.current = false;
    else {
      clearApiCache();
      setReloadNonce((value) => value + 1);
    }
  }, []));

  useEffect(() => {
    if (!currentFarmId || (!itemId && !routeLotId)) { setLoading(false); return; }
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setWarehouses([]);
    setSelectedWarehouseId(null);
    setBalances([]);
    void getAccessToken().then(async (token) => {
      if (!token) throw new MobileApiError('Phiên đăng nhập đã hết hạn.', 401);
      let resolvedItemId = itemId;
      if (!resolvedItemId && routeLotId) {
        const lotDetail = await getInventoryLot(token, currentFarmId, routeLotId, controller.signal).catch((cause: unknown) => {
          if (cause instanceof MobileApiError && cause.status === 404) return null;
          throw cause;
        });
        resolvedItemId = lotDetail?.itemId;
      }
      const itemPromise = resolvedItemId
        ? getItemById(token, currentFarmId, resolvedItemId, controller.signal).catch((cause: unknown) => {
          if (cause instanceof MobileApiError && cause.status === 404) return null;
          throw cause;
        })
        : Promise.resolve(null);
      return Promise.all([
        itemPromise,
        listWarehouses(token, currentFarmId),
      ]);
    }).then(([loadedItem, warehouseResponse]) => {
      if (cancelled) return;
      setItem(loadedItem && loadedItem.farmId === currentFarmId ? loadedItem : null);
      const farmWarehouses = warehouseResponse.data.filter((warehouse) => warehouse.farmId === currentFarmId);
      setWarehouses(farmWarehouses);
      setSelectedWarehouseId((current) => {
        if (routeWarehouseId) return farmWarehouses.some((warehouse) => warehouse.id === routeWarehouseId) ? routeWarehouseId : null;
        if (current && farmWarehouses.some((warehouse) => warehouse.id === current)) return current;
        return farmWarehouses[0]?.id ?? null;
      });
    }).catch((cause: unknown) => {
      if (cancelled || isAbortError(cause)) return;
      setError(cause instanceof Error ? cause.message : 'Không thể tải chi tiết tồn kho.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [currentFarmId, getAccessToken, itemId, reloadNonce, routeLotId, routeWarehouseId]);

  useEffect(() => {
    if (!currentFarmId || !selectedWarehouseId || !warehouses.some((warehouse) => warehouse.id === selectedWarehouseId)) {
      setBalances([]);
      setHasAvailableAsset(false);
      setAssetRows([]);
      setAssetTotal(0);
      setBalanceLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const effectiveItemId = item?.id ?? itemId;
    setBalanceLoading(true);
    setBalances([]);
    setHasAvailableAsset(false);
    setAssetRows([]);
    setAssetTotal(0);
    setAssetPage(1);
    setError(null);
    void getAccessToken().then((token) => {
      if (!token) throw new MobileApiError('Phiên đăng nhập đã hết hạn.', 401);
      const balanceRequest = listBalancesPage(
        token,
        currentFarmId,
        {
          warehouseId: selectedWarehouseId,
          itemId: effectiveItemId,
          lotId,
          positiveOnly: true,
          page: 1,
          pageSize: 100,
          skipCache: true,
        },
        controller.signal,
      );
      const assetRequest = item?.trackingMode === 'ASSET' && effectiveItemId
        ? listAssetsPage(
          token,
          currentFarmId,
          {
            warehouseId: selectedWarehouseId,
            itemId: effectiveItemId,
            status: 'AVAILABLE',
            page: 1,
            pageSize: 1,
            skipCache: true,
          },
          controller.signal,
        )
        : Promise.resolve(null);
      const assetListRequest = item?.trackingMode === 'ASSET' && effectiveItemId
        ? listAssetsPage(token, currentFarmId, {
          itemId: effectiveItemId,
          page: 1,
          pageSize: 100,
          skipCache: true,
        }, controller.signal)
        : Promise.resolve(null);
      return Promise.all([balanceRequest, assetRequest, assetListRequest]);
    }).then(([response, assetResponse, assetListResponse]) => {
      if (!cancelled) {
        setBalances(filterPositiveBalancesForScope(response.data, currentFarmId, selectedWarehouseId)
          .filter(({ balance }) => (!effectiveItemId || balance.itemId === effectiveItemId)
            && (!lotId || balance.lotId === lotId)));
        setHasAvailableAsset(Boolean(assetResponse && filterAvailableAssetsForScope(assetResponse.data, currentFarmId, selectedWarehouseId)
          .some(({ asset }) => asset.itemId === effectiveItemId)));
        setAssetRows(assetListResponse?.data.filter(({ asset }) => asset.farmId === currentFarmId && asset.itemId === effectiveItemId) ?? []);
        setAssetTotal(assetListResponse?.page.totalItems ?? 0);
      }
    }).catch((cause: unknown) => {
      if (cancelled || isAbortError(cause)) return;
      setError(cause instanceof Error ? cause.message : 'Không thể tải số dư của kho đã chọn.');
    }).finally(() => { if (!cancelled) setBalanceLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [currentFarmId, getAccessToken, item?.id, item?.trackingMode, itemId, lotId, reloadNonce, selectedWarehouseId, warehouses]);

  useEffect(() => {
    setSelectedAssetId((current) => assetRows.some(({ asset }) => asset.id === current) ? current : assetRows[0]?.asset.id ?? null);
  }, [assetRows]);

  useEffect(() => {
    if (!currentFarmId || !selectedAssetId || item?.trackingMode !== 'ASSET') {
      setSelectedAsset(null);
      setMaintenanceRecords([]);
      setAssetDetailLoading(false);
      return;
    }
    const controller = new AbortController();
    setSelectedAsset(null);
    setMaintenanceRecords([]);
    setMaintenanceTotal(0);
    setAssetHolderName(null);
    setLatestAssetActivity(null);
    setAssetDetailError(null);
    setAssetDetailLoading(true);
    void getAccessToken().then(async (token) => {
      if (!token) throw new MobileApiError('Phiên đăng nhập đã hết hạn.', 401);
      return Promise.all([
        getAssetById(token, currentFarmId, selectedAssetId, controller.signal),
        listMaintenanceRecordsPage(token, currentFarmId, { assetId: selectedAssetId, page: 1, pageSize: 2, skipCache: true }, controller.signal),
        apiRequest<{ data: { memberName: string } | null }>(`/assets/${encodeURIComponent(selectedAssetId)}/holder`, {
          token, params: { farmId: currentFarmId }, signal: controller.signal,
        }),
        apiRequest<{ data: Array<{ title: string; detail: string }>; page: { totalItems: number } }>(`/assets/${encodeURIComponent(selectedAssetId)}/history`, {
          token, params: { farmId: currentFarmId, kind: 'movements', page: 1, pageSize: 1 }, signal: controller.signal,
        }),
      ]);
    }).then(([asset, maintenance, holder, history]) => {
      if (controller.signal.aborted) return;
      if (asset.asset.farmId !== currentFarmId || asset.asset.itemId !== item?.id) {
        throw new Error('Tài sản không thuộc mặt hàng đang xem.');
      }
      setSelectedAsset(asset);
      setMaintenanceRecords(maintenance.data.filter((record) => record.assetId === selectedAssetId));
      setMaintenanceTotal(maintenance.page.totalItems);
      setAssetHolderName(holder.data?.memberName ?? null);
      setLatestAssetActivity(history.data[0] ? `${history.data[0].title} · ${history.data[0].detail}` : null);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted || isAbortError(cause)) return;
      setAssetDetailError(cause instanceof Error ? cause.message : 'Không thể tải hồ sơ tài sản.');
    }).finally(() => { if (!controller.signal.aborted) setAssetDetailLoading(false); });
    return () => controller.abort();
  }, [currentFarmId, getAccessToken, item?.id, item?.trackingMode, reloadNonce, selectedAssetId]);

  const warehouseById = useMemo(() => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])), [warehouses]);
  const selectedWarehouse = warehouses.find((warehouse) => warehouse.id === selectedWarehouseId);
  const totalQuantity = balances.reduce((total, entry) => total + Number(entry.balance.quantityOnHand || 0), 0);
  const farmName = data?.memberships.find(({ farm }) => farm.id === currentFarmId)?.farm.name ?? (data?.memberships.length === 1 ? data.memberships[0]?.farm.name : undefined) ?? 'Chưa chọn trang trại';
  const trackingLabel = item?.trackingMode === 'LOT' ? 'THEO LÔ' : item?.trackingMode === 'ASSET' ? 'TÀI SẢN' : 'SỐ LƯỢNG';
  const itemTypeLabel = item?.itemType === 'MATERIAL' ? 'Vật tư'
    : item?.itemType === 'PRODUCT' ? 'Sản phẩm'
      : item?.itemType === 'EQUIPMENT' ? 'Thiết bị'
        : item?.itemType ?? 'Chưa có dữ liệu';
  const unitLabel = item?.unitName && item.unitSymbol ? `${item.unitName} (${item.unitSymbol})` : item?.unitName ?? item?.unitSymbol ?? 'Chưa có dữ liệu';
  const selectedLotBalance = lotId ? balances.find(({ balance }) => balance.lotId === lotId) : undefined;
  const canIssueOrTransfer = item?.trackingMode === 'ASSET' ? hasAvailableAsset : balances.length > 0;
  const heroImageUrl = toThumbnailUrl(item?.imageUrl, 256);

  return <AppShell active="inventory">
    <PageHeader title={farmName} subtitle="Chi tiết tồn kho" onBack={() => router.back()} action={<View style={{ flexDirection: 'row', alignItems: 'center' }}><NotificationBell /><Pressable onPress={() => { clearApiCache(); setReloadNonce((v) => v + 1); Alert.alert('Đồng bộ', 'Dữ liệu đang được đồng bộ.'); }} style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}><Icon name="sync" color={colors.primary} /></Pressable></View>} />
    <View style={styles.breadcrumb}><Text style={styles.crumbMuted}>Tồn kho</Text><Icon name="chevron-right" size={16} color={colors.outline} /><Text style={styles.crumbStrong}>Chi tiết tồn kho</Text><Pill tone="amber"><Text style={styles.track}>{trackingLabel}</Text></Pill></View>
    <View style={styles.warehouseSelect}><View style={styles.warehouseSelectCopy}><Text style={styles.warehouseSelectLabel}>KHO ĐANG XEM</Text><Text style={styles.warehouseSelectValue}>{selectedWarehouse ? `${selectedWarehouse.code} • ${selectedWarehouse.name}` : loading ? 'Đang tải kho...' : 'Chưa xác định kho từ màn hình tồn kho'}</Text></View></View>

    {loading || balanceLoading ? <BeeLoader label="Đang tải tồn kho của kho đã chọn..." size="sm" /> : error ? <Text style={styles.error}>{error}</Text> : <>
      <Card style={styles.productCard}><HoneycombDecor muted size={46} /><View style={styles.productHead}><View style={styles.productIcon}>{heroImageUrl ? <Image source={{ uri: heroImageUrl }} style={styles.productImage} resizeMode="cover" /> : <Icon name={trackingLabel === 'TÀI SẢN' ? 'inventory-2' : trackingLabel === 'THEO LÔ' ? 'hive' : 'grain'} size={34} color={colors.primary} />}</View><View style={styles.productCopy}><Pill tone={totalQuantity > 0 ? 'success' : 'amber'}><Text style={styles.status}>{totalQuantity > 0 ? '● Đang lưu kho tại kho này' : '● Chưa có tồn tại kho này'}</Text></Pill><Text style={styles.productTitle}>{item?.name ?? 'Vật tư không còn trong danh mục'}</Text><View style={styles.codeBox}><Text style={styles.codeLabel}>Mã vật tư</Text><Text style={styles.codeValue}>{item?.code ?? itemId ?? 'Chưa có mã'}</Text></View></View></View><View style={styles.metaRow}><Text style={styles.metaText}>Theo dõi: {trackingLabel}</Text><Text style={styles.metaBullet}>•</Text><Text style={styles.metaText}>Tồn kho này: {formatQuantity(totalQuantity)} {item?.unitSymbol ?? item?.unitName ?? item?.itemType ?? 'đơn vị'}</Text></View>{lotId ? <Text style={styles.lotText}>Mã lô nội bộ: {selectedLotBalance?.lot?.lotCode ?? selectedLotBalance?.lotCode ?? 'Chưa có dữ liệu lô tại kho này'}</Text> : null}</Card>
      <Card style={styles.storageCard}><View style={styles.storageHeader}><Icon name="warehouse" color={colors.primary} /><Text style={styles.storageTitle}>Tồn kho & vị trí lưu trữ</Text><Pill tone={balances.length > 0 ? 'success' : 'amber'}><Text style={styles.status}>{balances.length > 0 ? 'Có tồn kho' : 'Chưa có tồn'}</Text></Pill></View>{balances.length === 0 ? <Text style={styles.message}>{selectedWarehouse ? `Kho ${selectedWarehouse.name} chưa có số dư dương cho vật tư này.` : 'Chưa xác định được kho đang xem.'}</Text> : balances.map((entry) => <View key={entry.balance.id} style={styles.location}><View style={styles.locationCopy}><Text style={styles.locationName}>{warehouseById.get(entry.balance.warehouseId)?.name ?? 'Kho không xác định'}</Text><Text style={styles.locationMeta}>{warehouseById.get(entry.balance.warehouseId)?.code ?? entry.balance.warehouseId}{item?.trackingMode === 'LOT' && entry.lot?.lotCode ? ` · Lô ${entry.lot.lotCode}` : ''}</Text></View><Text style={styles.locationValue}>{formatQuantity(entry.balance.quantityOnHand)} {item?.unitSymbol ?? item?.unitName ?? item?.itemType ?? 'đơn vị'}</Text></View>)}</Card>
      {item?.trackingMode === 'ASSET' ? <>
        <SectionTitle title="Hồ sơ từng tài sản" />
        <Card style={styles.assetListCard}>
          <Text style={styles.assetListSummary}>Toàn trang trại: {assetTotal} tài sản thuộc mặt hàng này · Đang hiện {assetRows.length}</Text>
          {assetRows.length === 0 ? <Text style={styles.message}>Chưa có hồ sơ tài sản.</Text> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.assetChoices}>{assetRows.map((entry) => <Pressable
            key={entry.asset.id}
            accessibilityRole="button"
            accessibilityLabel={`Xem thông tin tài sản ${entry.asset.assetCode}`}
            onPress={() => setSelectedAssetId(entry.asset.id)}
            style={({ pressed }) => [styles.assetRow, entry.asset.id === selectedAssetId && styles.assetRowSelected, pressed && styles.pressed]}
          >
            <View style={styles.assetRowCopy}>
              <Text style={styles.assetCode}>{entry.asset.assetCode}</Text>
              <Text style={styles.assetMeta}>{entry.locationName ?? 'Chưa có vị trí'} · {assetStatusLabel(entry.asset.status)}</Text>
              {entry.asset.serialNumber ? <Text style={styles.assetMeta}>Serial: {entry.asset.serialNumber}</Text> : null}
            </View>
            <Icon name={entry.asset.id === selectedAssetId ? 'check-circle' : 'chevron-right'} size={20} color={colors.primary} />
          </Pressable>)}</ScrollView>}
          {assetRows.length < assetTotal ? <PrimaryButton label="Xem thêm tài sản" icon="expand-more" onPress={loadMoreAssets} loading={loadingMoreAssets} /> : null}
        </Card>
        {selectedAssetId ? <>
          {assetDetailLoading ? <BeeLoader label="Đang tải thông tin vận hành tài sản..." size="sm" /> : null}
          {assetDetailError ? <Text style={styles.error}>{assetDetailError}</Text> : null}
          {selectedAsset && !assetDetailLoading ? <>
            <Card style={styles.selectedAssetCard}>
              <Text style={styles.selectedAssetTitle}>Tài sản {selectedAsset.asset.assetCode}</Text>
              <Info label="Tình trạng" value={assetStatusLabel(selectedAsset.asset.status)} />
              {selectedAsset.asset.serialNumber ? <Info label="Số serial" value={selectedAsset.asset.serialNumber} /> : null}
              <Info label="Kho lưu trữ" value={selectedAsset.locationName ?? 'Chưa có kho lưu trữ'} />
              <Info label="Vị trí chi tiết" value={selectedAsset.locationCode ?? 'Chưa có vị trí chi tiết'} />
            </Card>
            <Card style={styles.maintenanceCard}>
              <View style={styles.assetSectionHeading}><Icon name="manage-history" color={colors.primary} /><Text style={styles.assetSectionTitle}>Tiến trình bảo dưỡng</Text></View>
              <Text style={styles.assetMeta}>Lịch sử bảo dưỡng · {maintenanceTotal} bản ghi</Text>
              {maintenanceRecords.length ? maintenanceRecords.map((record) => <View key={record.id} style={styles.maintenanceRow}>
                <View style={styles.maintenanceLine} />
                <View style={styles.maintenanceCopy}>
                  <Text style={styles.maintenanceRecordTitle}>{maintenanceTypeLabel(record.maintenanceType)} · {formatAssetDate(record.completedAt ?? record.scheduledAt)}</Text>
                  <Text style={styles.assetMeta}>{maintenanceStatusLabel(record.status)}</Text>
                  <Text style={styles.assetMeta}>{record.resultNote ?? record.description ?? 'Chưa có mô tả'}</Text>
                  {record.finalDecision ? <Text style={styles.assetDecision}>{finalDecisionLabel(record.finalDecision)}</Text> : null}
                </View>
              </View>) : <Text style={styles.assetMeta}>Chưa có bản ghi bảo dưỡng.</Text>}
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/maintenance/history?assetId=${encodeURIComponent(selectedAsset.asset.id)}&assetCode=${encodeURIComponent(selectedAsset.asset.assetCode)}&itemName=${encodeURIComponent(item?.name ?? '')}` as never)}
                style={({ pressed }) => [styles.assetHistoryLink, pressed && styles.pressed]}
              >
                <Text style={styles.assetHistoryText}>Mở toàn bộ lịch sử ({maintenanceTotal})</Text>
                <Icon name="chevron-right" size={18} color={colors.primary} />
              </Pressable>
            </Card>
            <Card style={styles.activityCard}>
              <View style={styles.assetSectionHeading}><Icon name="history-edu" color={colors.primary} /><Text style={styles.assetSectionTitle}>Nhật ký vận hành gần nhất</Text></View>
              <Text style={styles.assetMeta}>{latestAssetActivity ?? selectedAsset.asset.note ?? 'Chưa có nhật ký vận hành.'}</Text>
            </Card>
            <SectionTitle title="Thông tin vận hành tài sản" />
            <View style={styles.operationCards}>
              <Card style={styles.operationCard}>
                <Icon name="badge" color={colors.primary} />
                <Text style={styles.operationLabel}>NGƯỜI PHỤ TRÁCH</Text>
                <Text style={styles.operationValue}>{assetHolderName ?? 'Chưa có dữ liệu phân công'}</Text>
                <Pill tone="amber"><Text style={styles.operationPill}>{assetStatusLabel(selectedAsset.asset.status)}</Text></Pill>
              </Card>
              <Card style={styles.operationCard}>
                <Icon name="event" color={colors.primary} />
                <Text style={styles.operationLabel}>BẢO DƯỠNG TIẾP THEO</Text>
                <Text style={styles.operationValue}>{formatAssetDate(selectedAsset.asset.nextMaintenanceDate)}</Text>
                <Text style={styles.assetMeta}>{maintenanceRecords[0]?.description ?? 'Chưa có lịch bảo dưỡng'}</Text>
                {maintenanceRecords[0] ? <Pill tone="success"><Text style={styles.operationPill}>{maintenanceRecords[0].finalDecision ? finalDecisionLabel(maintenanceRecords[0].finalDecision) : maintenanceStatusLabel(maintenanceRecords[0].status)}</Text></Pill> : null}
              </Card>
            </View>
          </> : null}
        </> : null}
      </> : null}
      <SectionTitle title="Thông tin chi tiết" />
      <Card style={styles.infoCard}>
        <Info label="Trạng thái danh mục" value={item?.status === 'ACTIVE' ? 'Đang hoạt động' : item?.status ?? 'Chưa có dữ liệu'} />
        <Info label="Loại vật phẩm" value={itemTypeLabel} />
        <Info label="Nhóm danh mục" value={item?.categoryName ?? 'Chưa có dữ liệu'} />
        <Info label="Cách quản lý" value={trackingLabel} />
        <Info label="Đơn vị tính" value={unitLabel} />
        <Info label="Mã vật tư" value={item?.code ?? 'Chưa có dữ liệu'} />
        <Info label="Kho lưu trữ" value={selectedWarehouse ? `${selectedWarehouse.code} - ${selectedWarehouse.name}` : 'Chưa xác định kho'} />
        <Info label="Số lượng tồn" value={`${formatQuantity(totalQuantity)} ${item?.unitSymbol ?? item?.unitName ?? 'đơn vị'}`} />
        {item?.minStockLevel != null ? <Info label="Định mức tồn tối thiểu" value={`${formatQuantity(item.minStockLevel)} ${item.unitSymbol ?? item.unitName ?? 'đơn vị'}`} /> : null}
        {lotId && selectedLotBalance ? <>
          <Info label="Mã lô nội bộ" value={selectedLotBalance.lot?.lotCode ?? selectedLotBalance.lotCode ?? 'Chưa có dữ liệu'} />
          {selectedLotBalance.lot?.supplierLotNumber ? <Info label="Số lô trên hàng" value={selectedLotBalance.lot.supplierLotNumber} /> : null}
          {selectedLotBalance.lot?.legacyLotNumber ? <Info label="Số lô cũ (tham khảo)" value={selectedLotBalance.lot.legacyLotNumber} /> : null}
          {selectedLotBalance.lot?.expiryDate ? <Info label="Hạn dùng của lô" value={new Date(selectedLotBalance.lot.expiryDate).toLocaleDateString('vi-VN')} /> : null}
        </> : null}
        <Info label="Trang trại hiện tại" value={farmName} />
      </Card>
      <View style={styles.actions}>
        <View style={styles.action}><PrimaryButton label="Tạo phiếu nhập" icon="input" onPress={() => openDocument('receipt')} /></View>
        {canIssueOrTransfer ? <View style={styles.action}><PrimaryButton label="Tạo phiếu xuất" icon="output" onPress={() => openDocument('issue')} /></View> : null}
        {canIssueOrTransfer && item?.trackingMode !== 'ASSET' ? <View style={styles.action}><PrimaryButton label="Điều chuyển kho" icon="swap-horiz" onPress={() => openDocument('transfer')} /></View> : null}
        {!canIssueOrTransfer && !balanceLoading ? <Text style={styles.noStockNotice}>Chưa có tồn dương tại kho này; chỉ có thể tạo phiếu nhập.</Text> : null}
      </View>
    </>}
  </AppShell>;

  function openDocument(type: 'receipt' | 'issue' | 'transfer') {
    if (!selectedWarehouseId) {
      Alert.alert('Chưa chọn kho', 'Chọn một kho thuộc farm hiện tại trước khi tạo phiếu.');
      return;
    }
    const scopedItemId = encodeURIComponent(item?.id ?? itemId ?? '');
    const scopedLot = lotId ? `&lotId=${encodeURIComponent(lotId)}` : '';
    if (type === 'transfer') {
      router.push(`/transfers/new?itemId=${scopedItemId}&sourceWarehouseId=${encodeURIComponent(selectedWarehouseId)}${scopedLot}` as never);
      return;
    }
    router.push(`/receipts/new?type=${type}&itemId=${scopedItemId}&warehouseId=${encodeURIComponent(selectedWarehouseId)}${scopedLot}` as never);
  }

  async function loadMoreAssets() {
    if (!currentFarmId || !item?.id || loadingMoreAssets || assetRows.length >= assetTotal) return;
    setLoadingMoreAssets(true);
    try {
      const token = await getAccessToken();
      if (!token) throw new MobileApiError('Phiên đăng nhập đã hết hạn.', 401);
      const nextPage = assetPage + 1;
      const response = await listAssetsPage(token, currentFarmId, { itemId: item.id, page: nextPage, pageSize: 100, skipCache: true });
      setAssetRows((current) => [...current, ...response.data.filter(({ asset }) => asset.farmId === currentFarmId && asset.itemId === item.id && !current.some((entry) => entry.asset.id === asset.id))]);
      setAssetPage(nextPage);
      setAssetTotal(response.page.totalItems);
    } catch (cause) {
      Alert.alert('Không thể tải tài sản', cause instanceof Error ? cause.message : 'Vui lòng thử lại.');
    } finally {
      setLoadingMoreAssets(false);
    }
  }
}

function assetStatusLabel(status: string) {
  const labels: Record<string, string> = {
    AVAILABLE: 'Sẵn sàng sử dụng',
    ASSIGNED: 'Đã cấp phát',
    IN_USE: 'Đang sử dụng',
    MAINTENANCE: 'Đang bảo trì',
    DAMAGED: 'Hư hỏng',
    LOST: 'Thất lạc',
    DISPOSED: 'Đã thanh lý',
    TRANSFER_PENDING: 'Chờ chuyển tài sản',
  };
  return labels[status] ?? status;
}

function maintenanceTypeLabel(type: string) {
  const labels: Record<string, string> = {
    PREVENTIVE: 'Bảo dưỡng định kỳ',
    CORRECTIVE: 'Sửa chữa',
    EMERGENCY: 'Sửa chữa đột xuất',
  };
  return labels[type] ?? type;
}

function maintenanceStatusLabel(status: string) {
  const labels: Record<string, string> = {
    SCHEDULED: 'Đã lên lịch',
    IN_PROGRESS: 'Đang bảo trì',
    RECEIVED: 'Đã nhận lại',
    COMPLETED: 'Đã nghiệm thu đạt',
    FAILED: 'Nghiệm thu không đạt',
  };
  return labels[status] ?? status;
}

function finalDecisionLabel(decision: string) {
  return decision === 'REUSE' ? 'Đã cho sử dụng lại' : decision === 'HOLD' ? 'Tạm giữ tài sản' : decision;
}

function formatAssetDate(value?: string | null) {
  if (!value) return 'Chưa có lịch bảo dưỡng';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN');
}

function Info({ label, value }: { label: string; value: string }) { return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  warehouseSelect: { minHeight: 52, paddingHorizontal: spacing.spaceMd, paddingVertical: spacing.spaceSm, borderRadius: radius.default, backgroundColor: colors.parchment, borderWidth: 1, borderColor: colors.outlineVariant, flexDirection: 'row', alignItems: 'center', gap: spacing.spaceSm },
  warehouseSelectCopy: { flex: 1, minWidth: 0, gap: 2 },
  warehouseSelectLabel: { ...typography.labelSm, color: colors.deepAmber },
  warehouseSelectValue: { ...typography.bodyMd, color: colors.onSurface, flexShrink: 1 },
  headerButton: { width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: spacing.spaceXs, flexWrap: 'wrap' },
  crumbMuted: { ...typography.bodySm, color: colors.onSurfaceVariant },
  crumbStrong: { ...typography.labelLg, color: colors.deepAmber },
  track: { ...typography.labelSm, color: colors.deepAmber },
  message: { ...typography.bodyMd, color: colors.onSurfaceVariant, textAlign: 'center', paddingVertical: spacing.spaceLg },
  error: { ...typography.bodySm, color: colors.error, backgroundColor: colors.errorContainer, borderRadius: radius.default, padding: spacing.spaceMd },
  productCard: { gap: spacing.spaceMd, position: 'relative', overflow: 'hidden' },
  productHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.spaceMd },
  productIcon: { width: 96, height: 96, borderRadius: radius.lg, backgroundColor: colors.honeyChip, alignItems: 'center', justifyContent: 'center' },
  productImage: { width: '100%', height: '100%', borderRadius: radius.lg },
  productCopy: { flex: 1, minWidth: 0, gap: spacing.spaceSm },
  status: { ...typography.labelSm, color: colors.statusSuccess, flexShrink: 1 },
  productTitle: { ...typography.headlineMd, color: colors.deepAmber, flexShrink: 1 },
  codeBox: { minHeight: 32, paddingHorizontal: spacing.spaceSm, paddingVertical: 6, borderRadius: radius.default, backgroundColor: colors.surfaceContainerLow, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.spaceSm },
  codeLabel: { ...typography.bodySm, color: colors.onSurfaceVariant },
  codeValue: { ...typography.labelSm, color: colors.deepAmber, flex: 1, minWidth: 0, textAlign: 'right' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.spaceSm, paddingTop: spacing.spaceSm, borderTopWidth: 1, borderTopColor: colors.outlineVariant },
  metaText: { ...typography.bodySm, color: colors.onSurfaceVariant, flexShrink: 1 },
  metaBullet: { ...typography.bodySm, color: colors.outline },
  lotText: { ...typography.bodySm, color: colors.secondary, flexShrink: 1 },
  storageCard: { gap: spacing.spaceMd },
  storageHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.spaceSm },
  storageTitle: { ...typography.headlineSm, color: colors.deepAmber, flex: 1, minWidth: 0 },
  location: { padding: spacing.spaceMd, borderRadius: radius.default, backgroundColor: colors.parchmentWarm, borderWidth: 1, borderColor: colors.secondaryContainer, flexDirection: 'row', alignItems: 'center', gap: spacing.spaceSm },
  locationCopy: { flex: 1, minWidth: 0 },
  locationName: { ...typography.labelLg, color: colors.onSurface, flexShrink: 1 },
  locationMeta: { ...typography.bodySm, color: colors.onSurfaceVariant, marginTop: 2, flexShrink: 1 },
  locationValue: { ...typography.labelLg, color: colors.deepAmber, flexShrink: 1, textAlign: 'right' },
  infoCard: { gap: spacing.spaceSm },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.spaceMd, paddingVertical: spacing.spaceSm, borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
  infoLabel: { ...typography.bodySm, color: colors.onSurfaceVariant, flex: 1, minWidth: 0 },
  infoValue: { ...typography.labelMd, color: colors.onSurface, flex: 1, minWidth: 0, textAlign: 'right' },
  assetListCard: { gap: spacing.spaceSm },
  assetListSummary: { ...typography.bodySm, color: colors.onSurfaceVariant },
  assetChoices: { gap: spacing.spaceSm, paddingVertical: spacing.spaceXs },
  assetRow: { width: 195, flexDirection: 'row', alignItems: 'center', gap: spacing.spaceSm, padding: spacing.spaceSm, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.default },
  assetRowSelected: { backgroundColor: colors.honeyChip, borderColor: colors.primary },
  assetRowCopy: { flex: 1, minWidth: 0, gap: 4 },
  assetCode: { ...typography.labelLg, color: colors.deepAmber },
  assetMeta: { ...typography.bodySm, color: colors.onSurfaceVariant },
  selectedAssetCard: { gap: spacing.spaceSm },
  selectedAssetTitle: { ...typography.headlineSm, color: colors.deepAmber },
  maintenanceCard: { gap: spacing.spaceMd, backgroundColor: colors.surfaceContainerLowest },
  assetSectionHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.spaceSm },
  assetSectionTitle: { ...typography.labelLg, color: colors.deepAmber, flex: 1, minWidth: 0 },
  maintenanceRow: { flexDirection: 'row', gap: spacing.spaceSm },
  maintenanceLine: { width: 3, borderRadius: radius.full, backgroundColor: colors.statusSuccess },
  maintenanceCopy: { flex: 1, minWidth: 0, gap: 4 },
  maintenanceRecordTitle: { ...typography.labelMd, color: colors.onSurface },
  assetDecision: { ...typography.labelSm, color: colors.statusSuccessStrong },
  assetHistoryLink: { minHeight: 44, paddingHorizontal: spacing.spaceMd, borderRadius: radius.default, borderWidth: 1, borderColor: colors.outlineVariant, flexDirection: 'row', alignItems: 'center', gap: spacing.spaceSm },
  assetHistoryText: { ...typography.labelMd, color: colors.primary, flex: 1 },
  activityCard: { gap: spacing.spaceSm, backgroundColor: colors.parchmentWarm, borderColor: colors.secondaryContainer },
  operationCards: { flexDirection: 'row', gap: spacing.spaceSm, flexWrap: 'wrap' },
  operationCard: { flex: 1, minWidth: 145, gap: spacing.spaceSm, backgroundColor: colors.surfaceContainerLowest, borderColor: colors.borderAmberGlow },
  operationLabel: { ...typography.labelSm, color: colors.onSurfaceVariant },
  operationValue: { ...typography.bodyMd, color: colors.onSurface, fontWeight: '700', flexShrink: 1 },
  operationPill: { ...typography.labelSm, color: colors.deepAmber, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: spacing.spaceSm, flexWrap: 'wrap' },
  action: { flex: 1, minWidth: 150 },
  noStockNotice: { ...typography.bodySm, color: colors.onSurfaceVariant, flexBasis: '100%', textAlign: 'center', padding: spacing.spaceSm, borderRadius: radius.default, backgroundColor: colors.surfaceContainerLow },
});
