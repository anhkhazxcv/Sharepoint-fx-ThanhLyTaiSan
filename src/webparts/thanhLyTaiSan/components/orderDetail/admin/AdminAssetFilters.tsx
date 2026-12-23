import * as React from 'react';
import { FilterPanel, MultiSelectField, SelectField } from '../../common';
import {
  ASSET_ACTIVITY_FILTER_OPTIONS,
  ASSET_PRICE_TYPE_OPTIONS,
  ASSET_STOCK_STATUS_FILTER_OPTIONS,
  toggleDropdownMultiSelectValue,
  type IAssetMonitorFilters
} from '../../domain/assetMonitorUtils';
import type { IAssetMonitor } from '../../hooks/useAssetMonitor';

export interface IAdminAssetFiltersProps {
  monitor: IAssetMonitor;
  totalCount: number;
}

export function AdminAssetFilters(props: IAdminAssetFiltersProps): React.ReactElement {
  const { filters, updateFilter, siteOptions, legalEntityOptions, conditionOptions, addressOptions } = props.monitor;

  const resultCount: number = props.monitor.filteredRecords.length;
  const activeCount: number =
    [filters.site, filters.legalEntity, filters.condition, filters.address, filters.priceType].filter(Boolean).length +
    (filters.stockStatusFilters.length ? 1 : 0) +
    (filters.activityFilters.length ? 1 : 0);

  return (
    <FilterPanel
      searchValue={filters.search}
      searchPlaceholder="Mã, tên, barcode"
      onSearchChange={(value: string): void => updateFilter('search', value)}
      activeCount={activeCount}
      resultText={(resultCount === props.totalCount ? '' : String(resultCount) + ' / ') + String(props.totalCount) + ' mã tài sản'}
      onClear={props.monitor.resetFilters}
    >
      <MultiSelectField
        label="Trạng thái tồn"
        placeholder="Tất cả"
        options={ASSET_STOCK_STATUS_FILTER_OPTIONS}
        values={filters.stockStatusFilters}
        onToggle={(value: string, isSelected: boolean): void =>
          updateFilter('stockStatusFilters', toggleDropdownMultiSelectValue(filters.stockStatusFilters, value, isSelected))
        }
      />

      <SelectField
        label="Địa điểm"
        value={filters.site || ''}
        options={siteOptions}
        emptyLabel="Tất cả"
        onChange={(value: string): void => updateFilter('site', value)}
      />

      <SelectField
        label="Pháp nhân"
        value={filters.legalEntity || ''}
        options={legalEntityOptions}
        emptyLabel="Tất cả"
        onChange={(value: string): void => updateFilter('legalEntity', value)}
      />

      <SelectField
        label="Tình trạng"
        value={filters.condition || ''}
        options={conditionOptions}
        emptyLabel="Tất cả"
        onChange={(value: string): void => updateFilter('condition', value)}
      />

      <SelectField
        label="Địa chỉ"
        value={filters.address || ''}
        options={addressOptions}
        emptyLabel="Tất cả"
        onChange={(value: string): void => updateFilter('address', value)}
      />

      <SelectField
        label="Giá"
        value={filters.priceType || ''}
        options={ASSET_PRICE_TYPE_OPTIONS}
        emptyLabel="Tất cả"
        onChange={(value: string): void => updateFilter('priceType', value as IAssetMonitorFilters['priceType'])}
      />

      <MultiSelectField
        label="Hoạt động"
        placeholder="Tất cả"
        options={ASSET_ACTIVITY_FILTER_OPTIONS}
        values={filters.activityFilters}
        onToggle={(value: string, isSelected: boolean): void =>
          updateFilter('activityFilters', toggleDropdownMultiSelectValue(filters.activityFilters, value, isSelected))
        }
      />
    </FilterPanel>
  );
}
