import * as React from 'react';
import { FilterPanel, SelectField, type ISelectOption } from './common';
import type { IAssetFilters, IFilterChip } from './types';

const SORT_OPTIONS: ISelectOption[] = [
  { value: 'latest', label: 'Mới nhất' },
  { value: 'priceAsc', label: 'Giá thấp đến cao' },
  { value: 'priceDesc', label: 'Giá cao đến thấp' },
  { value: 'nameAsc', label: 'Tên A-Z' }
];

export interface IFilterBarProps {
  filters: IAssetFilters;
  conditions: string[];
  sites: string[];
  addresses: string[];
  searchValue: string;
  resultCount: number;
  totalCount: number;
  sortValue: string;
  activeFilterChips: IFilterChip[];
  onFilterChange: (key: keyof IAssetFilters, value: string) => void;
  onSearchChange: (value: string) => void;
  onSortChange: (value: string) => void;
  onClearFilters: () => void;
}

export function FilterBar(props: IFilterBarProps): React.ReactElement {
  const { filters, onFilterChange } = props;
  const isFiltering: boolean = props.resultCount !== props.totalCount;

  return (
    <FilterPanel
      searchValue={props.searchValue}
      searchPlaceholder="Tên, mã tài sản, barcode"
      searchLabel="Tìm kiếm tài sản"
      onSearchChange={props.onSearchChange}
      activeCount={props.activeFilterChips.filter((chip: IFilterChip) => chip.key !== 'search').length}
      resultText={isFiltering ? String(props.resultCount) + ' / ' + String(props.totalCount) + ' tài sản' : String(props.totalCount) + ' tài sản'}
      onClear={props.onClearFilters}
    >
      <SelectField
        label="Tình trạng"
        emptyLabel="Tất cả"
        value={filters.condition}
        options={props.conditions}
        onChange={(value: string) => onFilterChange('condition', value)}
      />
      <SelectField
        label="Địa điểm"
        emptyLabel="Tất cả"
        value={filters.site}
        options={props.sites}
        onChange={(value: string) => onFilterChange('site', value)}
      />
      <SelectField
        label="Địa chỉ"
        emptyLabel="Tất cả"
        value={filters.address}
        options={props.addresses}
        onChange={(value: string) => onFilterChange('address', value)}
      />
      <SelectField label="Sắp xếp" value={props.sortValue} options={SORT_OPTIONS} onChange={props.onSortChange} />
    </FilterPanel>
  );
}
