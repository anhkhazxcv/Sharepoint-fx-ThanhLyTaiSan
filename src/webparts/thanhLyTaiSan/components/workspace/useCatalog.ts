import * as React from 'react';
import { LST_SAN_PHAM } from '../constants/sharePointLists';
import { useLatestRequest } from '../hooks/useLatestRequest';
import { mapCartRecordsToItems } from '../mappers/cartItemMapper';
import { getAssetsFromSharePoint } from '../services/assetCatalogService';
import { getCartItemsByUser } from '../services/cartService';
import type { IAssetItem, ICartItem, ICartLineRecord } from '../types';
import type { IWorkspaceAccess } from './useSession';

const MAX_SHAREPOINT_RETRIES: number = 5;

export interface ICatalogOptions extends IWorkspaceAccess {
  canAccessWorkspace: boolean;
}

export interface ICatalog {
  assets: IAssetItem[];
  setAssets: React.Dispatch<React.SetStateAction<IAssetItem[]>>;
  isLoadingAssets: boolean;
  assetLoadError: string;
  refreshAssets: () => Promise<IAssetItem[]>;
  reloadCatalog: () => void;
  cartItems: ICartItem[];
  isLoadingCart: boolean;
  cartLoadError: string;
  refreshCart: () => Promise<ICartItem[]>;
}

/** Danh sách tài sản và giỏ hàng của người dùng. */
export function useCatalog(options: ICatalogOptions): ICatalog {
  const { canAccessWorkspace } = options;
  const beginCartRequest = useLatestRequest();
  const [assets, setAssets] = React.useState<IAssetItem[]>([]);
  const [cartLineRecords, setCartLineRecords] = React.useState<ICartLineRecord[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = React.useState<boolean>(true);
  const [assetLoadError, setAssetLoadError] = React.useState<string>('');
  const [assetReloadKey, setAssetReloadKey] = React.useState<number>(0);
  const [isLoadingCart, setIsLoadingCart] = React.useState<boolean>(true);
  const [cartLoadError, setCartLoadError] = React.useState<string>('');
  const [cartReloadKey, setCartReloadKey] = React.useState<number>(0);

  const refreshAssets = React.useCallback((): Promise<IAssetItem[]> => {
    return getAssetsFromSharePoint({
      siteUrl: options.siteUrl,
      listTitle: LST_SAN_PHAM,
      spHttpClient: options.spHttpClient
    }).then((items: IAssetItem[]): IAssetItem[] => {
      setAssets(items);
      return items;
    });
  }, [options.siteUrl, options.spHttpClient]);

  const cartItems: ICartItem[] = React.useMemo((): ICartItem[] => {
    return mapCartRecordsToItems(assets, cartLineRecords);
  }, [assets, cartLineRecords]);

  const refreshCart = React.useCallback((): Promise<ICartItem[]> => {
    return getCartItemsByUser(options.siteUrl, options.spHttpClient, options.userEmail).then(
      (records: ICartLineRecord[]): ICartItem[] => {
        setCartLineRecords(records);
        return mapCartRecordsToItems(assets, records);
      }
    );
  }, [assets, options.siteUrl, options.spHttpClient, options.userEmail]);

  React.useEffect(() => {
    if (!canAccessWorkspace) {
      setAssets([]);
      setIsLoadingAssets(false);
      return;
    }

    let isMounted: boolean = true;
    let attemptCount: number = 0;

    setIsLoadingAssets(true);
    setAssetLoadError('');

    function loadAssets(): void {
      attemptCount += 1;

      refreshAssets()
        .then((): void => {
          if (isMounted) {
            setIsLoadingAssets(false);
          }
        })
        .catch((error: Error): void => {
          if (!isMounted) {
            return;
          }

          // eslint-disable-next-line no-console
          console.error('OrderWorkspace fetch assets error, attempt ' + String(attemptCount) + ':', error);

          if (attemptCount < MAX_SHAREPOINT_RETRIES) {
            const retryDelayMs: number = Math.min(1000 * Math.pow(2, attemptCount - 1), 8000);
            window.setTimeout((): void => {
              if (isMounted) {
                loadAssets();
              }
            }, retryDelayMs);
            return;
          }

          setAssets([]);
          setAssetLoadError('Không tải được dữ liệu SharePoint sau 5 lần thử. Vui lòng liên hệ đội IT Support.');
          setIsLoadingAssets(false);
        });
    }

    loadAssets();

    return () => {
      isMounted = false;
    };
  }, [assetReloadKey, canAccessWorkspace, refreshAssets]);

  const reloadCatalog = React.useCallback((): void => {
    if (assetLoadError) {
      // Tải lại tài sản xong sẽ kéo theo tải lại giỏ hàng.
      setAssetReloadKey((prevKey: number): number => prevKey + 1);
      return;
    }

    setCartReloadKey((prevKey: number): number => prevKey + 1);
  }, [assetLoadError]);

  React.useEffect(() => {
    if (!canAccessWorkspace || isLoadingAssets) {
      if (!canAccessWorkspace) {
        setCartLineRecords([]);
      }
      return;
    }

    const isCurrent: () => boolean = beginCartRequest();
    setIsLoadingCart(true);
    setCartLoadError('');

    getCartItemsByUser(options.siteUrl, options.spHttpClient, options.userEmail)
      .then((records: ICartLineRecord[]): void => {
        if (isCurrent()) {
          setCartLineRecords(records);
          setIsLoadingCart(false);
        }
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải giỏ hàng từ SharePoint', error);
        if (isCurrent()) {
          setCartLoadError('Không tải được giỏ hàng.');
          setIsLoadingCart(false);
        }
      });
  }, [beginCartRequest, canAccessWorkspace, cartReloadKey, isLoadingAssets, options.siteUrl, options.spHttpClient, options.userEmail]);

  return {
    assets,
    setAssets,
    isLoadingAssets,
    assetLoadError,
    refreshAssets,
    reloadCatalog,
    cartItems,
    isLoadingCart,
    cartLoadError,
    refreshCart
  };
}
