import * as React from 'react';
import { Dropdown, type IDropdownOption } from '@fluentui/react';
import {
  ASSET_ACTIVITY_FILTER_OPTIONS,
  ASSET_PRICE_TYPE_OPTIONS,
  ASSET_STOCK_STATUS_FILTER_OPTIONS,
  toDropdownOptions,
  toggleDropdownMultiSelectValue,
  type IAssetMonitorFilters
} from '../../domain/assetMonitorUtils';
import type { IAssetMonitor } from '../../hooks/useAssetMonitor';
import styles from '../AdminAssetMonitorPage.module.scss';

function mapStringOptions(values: string[]): IDropdownOption[] {
  return toDropdownOptions(
    values.map((value: string) => ({ value, label: value })),
    true
  );
}

function renderMultiSelectTitle(
  selectedKeys: string[],
  options: Array<{ value: string; label: string }>
): React.ReactElement {
  if (!selectedKeys.length) {
    return <span>Tất cả</span>;
  }

  const selectedLabels: string[] = selectedKeys
    .map((key: string) => options.filter((option) => option.value === key)[0]?.label)
    .filter(Boolean) as string[];

  return (
    <span className={styles.multiSelectTitle}>
      <span className={styles.multiSelectCount}>{selectedKeys.length} đã chọn</span>
      <span className={styles.multiSelectSummary}>{selectedLabels.join(', ')}</span>
    </span>
  );
}

export interface IAdminAssetFiltersProps {
  monitor: IAssetMonitor;
}

export function AdminAssetFilters(props: IAdminAssetFiltersProps): React.ReactElement {
  const { filters, updateFilter, siteOptions, legalEntityOptions, conditionOptions, addressOptions } = props.monitor;

  return (
    <>
      <div className={styles.filterPanel}>
        <label className={styles.filterField}>
          <span className={styles.filterLabel}>Tìm kiếm</span>
          <input
            type="search"
            className={styles.input}
            placeholder="Mã, tên, barcode"
            value={filters.search}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateFilter('search', event.target.value)}
          />
        </label>

        <Dropdown
          className={styles.filterDropdown}
          label="Trạng thái tồn"
          placeholder="Tất cả"
          multiSelect
          options={toDropdownOptions(ASSET_STOCK_STATUS_FILTER_OPTIONS)}
          selectedKeys={filters.stockStatusFilters}
          onRenderTitle={(): React.ReactElement =>
            renderMultiSelectTitle(filters.stockStatusFilters, ASSET_STOCK_STATUS_FILTER_OPTIONS)
          }
          onChange={(_event, option): void => {
            if (!option) {
              return;
            }

            updateFilter(
              'stockStatusFilters',
              toggleDropdownMultiSelectValue(filters.stockStatusFilters, String(option.key), !!option.selected)
            );
          }}
        />

        <Dropdown
          className={styles.filterDropdown}
          label="Site"
          placeholder="Tất cả"
          options={mapStringOptions(siteOptions)}
          selectedKey={filters.site || ''}
          onChange={(_event, option): void => updateFilter('site', String(option?.key ?? ''))}
        />

        <Dropdown
          className={styles.filterDropdown}
          label="Pháp nhân"
          placeholder="Tất cả"
          options={mapStringOptions(legalEntityOptions)}
          selectedKey={filters.legalEntity || ''}
          onChange={(_event, option): void => updateFilter('legalEntity', String(option?.key ?? ''))}
        />

        <Dropdown
          className={styles.filterDropdown}
          label="Tình trạng"
          placeholder="Tất cả"
          options={mapStringOptions(conditionOptions)}
          selectedKey={filters.condition || ''}
          onChange={(_event, option): void => updateFilter('condition', String(option?.key ?? ''))}
        />
      </div>

      <div className={styles.advancedFilters}>
        <Dropdown
          className={styles.filterDropdown}
          label="Địa chỉ"
          placeholder="Tất cả"
          options={mapStringOptions(addressOptions)}
          selectedKey={filters.address || ''}
          onChange={(_event, option): void => updateFilter('address', String(option?.key ?? ''))}
        />

        <Dropdown
          className={styles.filterDropdown}
          label="Giá"
          placeholder="Tất cả"
          options={toDropdownOptions(ASSET_PRICE_TYPE_OPTIONS, true)}
          selectedKey={filters.priceType || ''}
          onChange={(_event, option): void =>
            updateFilter('priceType', String(option?.key ?? '') as IAssetMonitorFilters['priceType'])
          }
        />

        <Dropdown
          className={styles.filterDropdown}
          label="Hoạt động"
          placeholder="Tất cả"
          multiSelect
          options={toDropdownOptions(ASSET_ACTIVITY_FILTER_OPTIONS)}
          selectedKeys={filters.activityFilters}
          onRenderTitle={(): React.ReactElement =>
            renderMultiSelectTitle(filters.activityFilters, ASSET_ACTIVITY_FILTER_OPTIONS)
          }
          onChange={(_event, option): void => {
            if (!option) {
              return;
            }

            updateFilter(
              'activityFilters',
              toggleDropdownMultiSelectValue(filters.activityFilters, String(option.key), !!option.selected)
            );
          }}
        />
      </div>
    </>
  );
}
