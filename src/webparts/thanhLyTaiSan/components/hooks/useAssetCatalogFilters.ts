import * as React from 'react';
import {
  DEFAULT_ASSET_FILTERS,
  buildSearchableAssets,
  filterAndSortAssets,
  getActiveFilterChips,
  type ISearchableAsset,
  type TAssetSortOption
} from '../domain/assetCatalog';
import type { IAssetFilters, IAssetItem, IFilterChip } from '../types';

const SEARCH_DELAY_MS: number = 250;

export interface IAssetCatalogFilters {
  filters: IAssetFilters;
  searchInput: string;
  setSearchInput: React.Dispatch<React.SetStateAction<string>>;
  searchValue: string;
  sortValue: TAssetSortOption;
  setSortValue: React.Dispatch<React.SetStateAction<TAssetSortOption>>;
  visibleAssets: IAssetItem[];
  activeFilterChips: IFilterChip[];
  handleFilterChange: (key: keyof IAssetFilters, value: string) => void;
  handleRemoveFilterChip: (key: string) => void;
  handleClearAllFilters: () => void;
}

/** Tìm kiếm, lọc và sắp xếp danh sách tài sản ở trang Đăng ký mua. */
export function useAssetCatalogFilters(assets: IAssetItem[]): IAssetCatalogFilters {
  const [filters, setFilters] = React.useState<IAssetFilters>(DEFAULT_ASSET_FILTERS);
  const [searchInput, setSearchInput] = React.useState<string>('');
  const [searchValue, setSearchValue] = React.useState<string>('');
  const [sortValue, setSortValue] = React.useState<TAssetSortOption>('latest');

  React.useEffect(() => {
    const timerId: number = window.setTimeout((): void => {
      setSearchValue(searchInput);
    }, SEARCH_DELAY_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [searchInput]);

  const searchableAssets: ISearchableAsset[] = React.useMemo(() => buildSearchableAssets(assets), [assets]);
  const visibleAssets: IAssetItem[] = React.useMemo(
    () => filterAndSortAssets(searchableAssets, filters, searchValue, sortValue),
    [filters, searchableAssets, searchValue, sortValue]
  );
  const activeFilterChips: IFilterChip[] = React.useMemo(
    () => getActiveFilterChips(filters, searchValue, sortValue),
    [filters, searchValue, sortValue]
  );

  const handleFilterChange = React.useCallback((key: keyof IAssetFilters, value: string) => {
    setFilters((prevState) => ({
      ...prevState,
      [key]: value
    }));
  }, []);

  const handleRemoveFilterChip = React.useCallback((key: string) => {
    if (key === 'search') {
      setSearchInput('');
      setSearchValue('');
      return;
    }

    if (key === 'sort') {
      setSortValue('latest');
      return;
    }

    setFilters((prevState) => ({ ...prevState, [key]: '' }));
  }, []);

  const handleClearAllFilters = React.useCallback(() => {
    setFilters(DEFAULT_ASSET_FILTERS);
    setSearchInput('');
    setSearchValue('');
    setSortValue('latest');
  }, []);

  return {
    filters,
    searchInput,
    setSearchInput,
    searchValue,
    sortValue,
    setSortValue,
    visibleAssets,
    activeFilterChips,
    handleFilterChange,
    handleRemoveFilterChip,
    handleClearAllFilters
  };
}
