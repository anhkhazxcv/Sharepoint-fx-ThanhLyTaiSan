import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { loadConfigRecords, type IConfigRecord } from '../services/configService';

export interface IConfigRecordsState {
  records: IConfigRecord[] | undefined;
  isLoading: boolean;
  loadError: string;
  load: () => Promise<void>;
  /** false khi màn Cấu hình đã đóng: không cập nhật state nữa. */
  isMountedRef: React.MutableRefObject<boolean>;
}

export function useConfigRecords(siteUrl: string, spHttpClient: SPHttpClient): IConfigRecordsState {
  const [records, setRecords] = React.useState<IConfigRecord[] | undefined>(undefined);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const isMountedRef = React.useRef<boolean>(true);

  const load = React.useCallback((): Promise<void> => {
    setIsLoading(true);
    setLoadError('');

    return loadConfigRecords(siteUrl, spHttpClient).then(
      (nextRecords: IConfigRecord[]): void => {
        if (isMountedRef.current) {
          setRecords(nextRecords);
          setIsLoading(false);
        }
      },
      (error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình', error);
        if (isMountedRef.current) {
          setLoadError('Không tải được cấu hình.');
          setIsLoading(false);
        }
      }
    );
  }, [siteUrl, spHttpClient]);

  React.useEffect(() => {
    isMountedRef.current = true;
    load().then((): undefined => undefined, (): undefined => undefined);
    return (): void => {
      isMountedRef.current = false;
    };
  }, [load]);

  return { records, isLoading, loadError, load, isMountedRef };
}
