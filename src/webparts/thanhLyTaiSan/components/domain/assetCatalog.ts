import type { IAssetFilters, IAssetItem, IFilterChip } from '../types';

export type TAssetSortOption = 'latest' | 'priceAsc' | 'priceDesc' | 'nameAsc';

export const DEFAULT_ASSET_FILTERS: IAssetFilters = {
  condition: '',
  site: '',
  address: ''
};

function normalizeKeyword(value: string): string {
  return value
    .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
    .replace(/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, 'A')
    .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
    .replace(/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, 'E')
    .replace(/[ìíịỉĩ]/g, 'i')
    .replace(/[ÌÍỊỈĨ]/g, 'I')
    .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
    .replace(/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, 'O')
    .replace(/[ùúụủũưừứựửữ]/g, 'u')
    .replace(/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, 'U')
    .replace(/[ỳýỵỷỹ]/g, 'y')
    .replace(/[ỲÝỴỶỸ]/g, 'Y')
    .replace(/[đ]/g, 'd')
    .replace(/[Đ]/g, 'D')
    .trim()
    .toLowerCase();
}

export function getUniqueValues(items: IAssetItem[], key: keyof IAssetItem): string[] {
  const valueSet: Set<string> = new Set<string>();

  items.forEach((item: IAssetItem): void => {
    const value: string = String(item[key] || '').trim();

    if (value) {
      valueSet.add(value);
    }
  });

  const values: string[] = [];
  valueSet.forEach((value: string) => {
    values.push(value);
  });

  return values.sort((left: string, right: string) => left.localeCompare(right, 'vi'));
}

export interface ISearchableAsset {
  asset: IAssetItem;
  normalizedCode: string;
  normalizedName: string;
  normalizedBarcode: string;
  normalizedAddress: string;
}

export function getSortLabel(sortValue: TAssetSortOption): string {
  switch (sortValue) {
    case 'priceAsc':
      return 'Giá thấp đến cao';
    case 'priceDesc':
      return 'Giá cao đến thấp';
    case 'nameAsc':
      return 'Tên A-Z';
    case 'latest':
    default:
      return 'Mới nhất';
  }
}

export function getActiveFilterChips(filters: IAssetFilters, searchValue: string, sortValue: TAssetSortOption): IFilterChip[] {
  const chips: IFilterChip[] = [];

  if (filters.condition) {
    chips.push({ key: 'condition', label: 'Tình trạng: ' + filters.condition });
  }

  if (filters.site) {
    chips.push({ key: 'site', label: 'Địa điểm: ' + filters.site });
  }

  if (filters.address) {
    chips.push({ key: 'address', label: 'Địa chỉ: ' + filters.address });
  }

  if (searchValue.trim()) {
    chips.push({ key: 'search', label: 'Từ khóa: ' + searchValue.trim() });
  }

  if (sortValue !== 'latest') {
    chips.push({ key: 'sort', label: 'Sắp xếp: ' + getSortLabel(sortValue) });
  }

  return chips;
}

/** Chuẩn hóa sẵn chữ để tìm kiếm không dấu nhanh khi gõ. */
export function buildSearchableAssets(assets: IAssetItem[]): ISearchableAsset[] {
  return assets.map((asset: IAssetItem): ISearchableAsset => ({
    asset,
    normalizedCode: normalizeKeyword(asset.assetCode),
    normalizedName: normalizeKeyword(asset.assetName),
    normalizedBarcode: normalizeKeyword(asset.barcode),
    normalizedAddress: normalizeKeyword(asset.address)
  }));
}

/** Tài sản mở cho người mua, khớp bộ lọc; hàng còn luôn xếp trước hàng hết. */
export function filterAndSortAssets(
  searchableAssets: ISearchableAsset[],
  filters: IAssetFilters,
  searchValue: string,
  sortValue: TAssetSortOption
): IAssetItem[] {
  const keyword: string = normalizeKeyword(searchValue);

  return searchableAssets
    .filter((entry: ISearchableAsset) => {
      const asset: IAssetItem = entry.asset;

      if (!asset.isVisibleToBuyer) {
        return false;
      }

      const matchesCondition: boolean = !filters.condition || asset.condition === filters.condition;
      const matchesSite: boolean = !filters.site || asset.site === filters.site;
      const matchesAddress: boolean = !filters.address || asset.address === filters.address;
      const matchesSearch: boolean =
        !keyword ||
        entry.normalizedCode.indexOf(keyword) >= 0 ||
        entry.normalizedName.indexOf(keyword) >= 0 ||
        entry.normalizedBarcode.indexOf(keyword) >= 0 ||
        entry.normalizedAddress.indexOf(keyword) >= 0;

      return matchesCondition && matchesSite && matchesAddress && matchesSearch;
    })
    .map((entry: ISearchableAsset) => entry.asset)
    .slice()
    .sort((left: IAssetItem, right: IAssetItem) => {
      const stockPriority: number = Number(right.quantity > 0) - Number(left.quantity > 0);

      if (stockPriority !== 0) {
        return stockPriority;
      }

      switch (sortValue) {
        case 'priceAsc':
          return left.price - right.price;
        case 'priceDesc':
          return right.price - left.price;
        case 'nameAsc':
          return left.assetName.localeCompare(right.assetName, 'vi');
        case 'latest':
        default:
          return right.id.localeCompare(left.id);
      }
    });
}
