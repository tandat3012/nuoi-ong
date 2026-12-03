export function isStoreNavItemActive(
  href: string,
  pathname: string,
  currentSearch: URLSearchParams,
): boolean {
  const [itemPath, itemQuery = ''] = href.split('?');
  if (itemPath !== pathname) return false;

  const expectedSearch = new URLSearchParams(itemQuery);
  if (itemPath === '/products' && expectedSearch.size === 0) {
    return !currentSearch.has('category') && !currentSearch.has('kind');
  }

  for (const [key, value] of expectedSearch) {
    if (currentSearch.get(key) !== value) return false;
  }

  return true;
}
