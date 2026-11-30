export type InventoryQrScan =
  | { kind: 'inventory'; value: string }
  | { kind: 'item'; value: string }
  | { kind: 'token'; value: string }
  | { kind: 'expo'; value: string }
  | { kind: 'empty'; value: '' };

function decodeRouteValue(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Classifies supported QR URLs and raw tokens without deciding how a document uses them. */
export function parseInventoryQr(value: string): InventoryQrScan {
  const trimmed = value.trim();
  if (!trimmed) return { kind: 'empty', value: '' };
  if (/^exp:\/\//i.test(trimmed)) return { kind: 'expo', value: trimmed };

  const inventoryMatch = trimmed.match(/\/scan\/inventory\/([^/?#]+)/i);
  if (inventoryMatch?.[1]) return { kind: 'inventory', value: decodeRouteValue(inventoryMatch[1]) };

  const itemMatch = trimmed.match(/\/scan\/item\/([^/?#]+)/i);
  if (itemMatch?.[1]) return { kind: 'item', value: decodeRouteValue(itemMatch[1]) };

  const genericRouteMatch = trimmed.match(/\/scan\/([^/?#]+)/i);
  if (genericRouteMatch?.[1]) return { kind: 'token', value: decodeRouteValue(genericRouteMatch[1]) };
  return { kind: 'token', value: trimmed };
}
