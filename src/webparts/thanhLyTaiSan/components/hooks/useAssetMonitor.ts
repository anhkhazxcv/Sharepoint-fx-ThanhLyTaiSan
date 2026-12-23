import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import {
  DEFAULT_ASSET_MONITOR_FILTERS,
  DEFAULT_ASSET_MONITOR_SORT,
  buildRelatedOrders,
  computeAssetMonitorKpi,
  filterAssetMonitorRecords,
  getUniqueAssetFieldValues,
  sortAssetMonitorRecords,
  type IAssetMonitorFilters,
  type IAssetMonitorRecord,
  type IAssetMonitorSortState,
  type IAssetOrderLink
} from '../domain/assetMonitorUtils';
import { buildAssetMonitorData, getAllCartLineRecords } from '../services/assetMonitorService';
import type { IAssetItem, ICartLineRecord, IUserTransactionRecord } from '../types';
import { usePagination, type IPaginationProps } from './usePagination';

const PAGE_SIZE_OPTIONS: number[] = [10, 20, 50];

export interface IAssetMonitorOptions {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  assets: IAssetItem[];
  transactions: IUserTransactionRecord[];
  lowStockThreshold: number;
  onAssetsRefresh?: () => Promise<unknown>;
}

export interface IAssetMonitor {
  isLoading: boolean;
  loadError: string;
  reloadCartLines: () => Promise<void>;
  /** Tải lại cả giỏ hàng lẫn tài sản, sau khi nhập hoặc xóa. */
  refreshAssetData: () => void;
  cartLineCount: number;
  filters: IAssetMonitorFilters;
  updateFilter: <K extends keyof IAssetMonitorFilters>(key: K, value: IAssetMonitorFilters[K]) => void;
  resetFilters: () => void;
  sortState: IAssetMonitorSortState;
  setSortState: (sort: IAssetMonitorSortState) => void;
  filteredRecords: IAssetMonitorRecord[];
  pageItems: IAssetMonitorRecord[];
  paginationProps: IPaginationProps;
  kpi: ReturnType<typeof computeAssetMonitorKpi>;
  selectedRecord: IAssetMonitorRecord | undefined;
  setSelectedProductCode: (productCode: string | undefined) => void;
  relatedOrders: IAssetOrderLink[];
  siteOptions: string[];
  legalEntityOptions: string[];
  conditionOptions: string[];
  addressOptions: string[];
}

/** Ghép tồn kho, đơn hàng và giỏ hàng để giám sát tài sản. */
export function useAssetMonitor(options: IAssetMonitorOptions): IAssetMonitor {
  const [cartLines, setCartLines] = React.useState<ICartLineRecord[]>([]);
  const [filters, setFilters] = React.useState<IAssetMonitorFilters>(DEFAULT_ASSET_MONITOR_FILTERS);
  const [sortState, setSortState] = React.useState<IAssetMonitorSortState>(DEFAULT_ASSET_MONITOR_SORT);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const [selectedProductCode, setSelectedProductCode] = React.useState<string | undefined>(undefined);
  const transactionSignature: string = React.useMemo(() => {
    return options.transactions
      .map((transaction) => transaction.orderId + ':' + String(transaction.items.length))
      .join('|');
  }, [options.transactions]);

  const reloadCartLines = React.useCallback((): Promise<void> => {
    setIsLoading(true);
    setLoadError('');

    return getAllCartLineRecords(options.siteUrl, options.spHttpClient)
      .then((lines: ICartLineRecord[]) => {
        setCartLines(lines);
      })
      .catch((error: Error) => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải dữ liệu giám sát tài sản', error);
        setLoadError('Không tải được dữ liệu giám sát tài sản từ SharePoint.');
      })
      .then(
        () => {
          setIsLoading(false);
        },
        () => {
          setIsLoading(false);
        }
      );
  }, [options.siteUrl, options.spHttpClient]);

  React.useEffect(() => {
    reloadCartLines().catch(() => {
      // handled in reloadCartLines
    });
  }, [reloadCartLines]);

  const records: IAssetMonitorRecord[] = React.useMemo(() => {
    return buildAssetMonitorData(options.assets, options.transactions, cartLines).records;
  }, [options.assets, options.transactions, cartLines, transactionSignature]);

  const filteredRecords: IAssetMonitorRecord[] = React.useMemo(() => {
    return sortAssetMonitorRecords(
      filterAssetMonitorRecords(records, filters, options.lowStockThreshold),
      sortState,
      options.lowStockThreshold
    );
  }, [filters, options.lowStockThreshold, records, sortState]);

  const kpi = React.useMemo(
    () => computeAssetMonitorKpi(filteredRecords, options.lowStockThreshold),
    [filteredRecords, options.lowStockThreshold]
  );
  const { pageItems, paginationProps } = usePagination<IAssetMonitorRecord>(filteredRecords, PAGE_SIZE_OPTIONS, [
    filters,
    sortState
  ]);

  const selectedRecord: IAssetMonitorRecord | undefined = React.useMemo(() => {
    if (!selectedProductCode) {
      return undefined;
    }

    return records.filter((record: IAssetMonitorRecord) => record.asset.assetCode === selectedProductCode)[0];
  }, [records, selectedProductCode]);

  const relatedOrders: IAssetOrderLink[] = React.useMemo(() => {
    if (!selectedProductCode) {
      return [];
    }

    return buildRelatedOrders(selectedProductCode, options.transactions);
  }, [options.transactions, selectedProductCode]);

  const siteOptions: string[] = React.useMemo(() => getUniqueAssetFieldValues(records, 'site'), [records]);
  const legalEntityOptions: string[] = React.useMemo(() => getUniqueAssetFieldValues(records, 'legalEntity'), [records]);
  const conditionOptions: string[] = React.useMemo(() => getUniqueAssetFieldValues(records, 'condition'), [records]);
  const addressOptions: string[] = React.useMemo(() => getUniqueAssetFieldValues(records, 'address'), [records]);

  function updateFilter<K extends keyof IAssetMonitorFilters>(key: K, value: IAssetMonitorFilters[K]): void {
    setFilters((prevState: IAssetMonitorFilters) => ({
      ...prevState,
      [key]: value
    }));
  }

  function refreshAssetData(): void {
    const refreshTasks: Promise<unknown>[] = [reloadCartLines()];

    if (options.onAssetsRefresh) {
      refreshTasks.push(options.onAssetsRefresh());
    }

    Promise.all(refreshTasks).catch(() => {
      // errors handled in individual tasks
    });
  }

  return {
    isLoading,
    loadError,
    reloadCartLines,
    refreshAssetData,
    cartLineCount: cartLines.length,
    filters,
    updateFilter,
    resetFilters: (): void => setFilters(DEFAULT_ASSET_MONITOR_FILTERS),
    sortState,
    setSortState,
    filteredRecords,
    pageItems,
    paginationProps,
    kpi,
    selectedRecord,
    setSelectedProductCode,
    relatedOrders,
    siteOptions,
    legalEntityOptions,
    conditionOptions,
    addressOptions
  };
}
