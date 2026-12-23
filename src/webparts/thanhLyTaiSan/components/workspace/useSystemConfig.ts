import * as React from 'react';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_MAX_ORDER } from '../constants/configDefaults';
import { getAllBankInfoByLegalEntity, getBankInfoFromSharePoint } from '../services/bankInfoService';
import {
  getLowStockThresholdConfig,
  getMaxOrderConfig,
  getStopSellingConfig,
  isUserBlacklisted as checkUserBlacklisted
} from '../services/configService';
import type { IBankInfoRecord } from '../types';
import type { IWorkspaceAccess } from './useSession';

export interface ISystemConfigOptions extends IWorkspaceAccess {
  canAccessWorkspace: boolean;
}

export interface ISystemConfig {
  maxOrder: number;
  lowStockThreshold: number;
  isStopSellingEnabled: boolean;
  isUserBlacklisted: boolean;
  bankInfoMap: Record<string, IBankInfoRecord>;
  reloadConfig: () => void;
  reloadBankInfo: () => void;
}

/** Hạn mức, ngưỡng, danh sách chặn và tài khoản nhận tiền đang áp dụng. */
export function useSystemConfig(options: ISystemConfigOptions): ISystemConfig {
  const { canAccessWorkspace } = options;
  const [maxOrder, setMaxOrder] = React.useState<number>(DEFAULT_MAX_ORDER);
  const [lowStockThreshold, setLowStockThreshold] = React.useState<number>(DEFAULT_LOW_STOCK_THRESHOLD);
  const [isStopSellingEnabled, setIsStopSellingEnabled] = React.useState<boolean>(false);
  const [isUserBlacklisted, setIsUserBlacklisted] = React.useState<boolean>(false);
  const [bankInfoMap, setBankInfoMap] = React.useState<Record<string, IBankInfoRecord>>({});

  const reloadBankInfo = React.useCallback((): void => {
    getAllBankInfoByLegalEntity(options.siteUrl, options.spHttpClient)
      .then((records: Record<string, IBankInfoRecord>) => {
        if (Object.keys(records).length) {
          setBankInfoMap(records);
        } else {
          return getBankInfoFromSharePoint(options.siteUrl, options.spHttpClient).then(
            (record: IBankInfoRecord | undefined): void => {
              if (record) {
                setBankInfoMap({ '': record });
              }
            }
          );
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải thông tin ngân hàng', error);
        getBankInfoFromSharePoint(options.siteUrl, options.spHttpClient)
          .then((record: IBankInfoRecord | undefined): void => {
            if (record) {
              setBankInfoMap({ '': record });
            }
          })
          .catch((): void => {
            // silent
          });
      });
  }, [options.siteUrl, options.spHttpClient]);

  React.useEffect(() => {
    if (!canAccessWorkspace) {
      setBankInfoMap({});
      return;
    }

    reloadBankInfo();
  }, [canAccessWorkspace, reloadBankInfo]);

  const reloadConfig = React.useCallback((): void => {
    getMaxOrderConfig(options.siteUrl, options.spHttpClient)
      .then((value: number): void => {
        setMaxOrder(value);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình MaxOrder', error);
      });

    getLowStockThresholdConfig(options.siteUrl, options.spHttpClient)
      .then((value: number): void => {
        setLowStockThreshold(value);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình LowStockThreshold', error);
      });

    getStopSellingConfig(options.siteUrl, options.spHttpClient)
      .then((isEnabled: boolean): void => {
        setIsStopSellingEnabled(isEnabled);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình StopSelling', error);
        setIsStopSellingEnabled(false);
      });

    checkUserBlacklisted(options.siteUrl, options.spHttpClient, options.userEmail)
      .then((isBlacklisted: boolean): void => {
        setIsUserBlacklisted(isBlacklisted);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình BlackListUser', error);
        setIsUserBlacklisted(false);
      });
  }, [options.siteUrl, options.spHttpClient, options.userEmail]);

  React.useEffect(() => {
    if (canAccessWorkspace) {
      reloadConfig();
    }
  }, [canAccessWorkspace, reloadConfig]);

  return {
    maxOrder,
    lowStockThreshold,
    isStopSellingEnabled,
    isUserBlacklisted,
    bankInfoMap,
    reloadConfig,
    reloadBankInfo
  };
}
