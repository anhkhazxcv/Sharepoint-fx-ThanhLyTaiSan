import * as React from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import type { SPHttpClient } from '@microsoft/sp-http';
import type { IOrderDetail } from '../orderDetail/types';
import type { IAssetItem, ICartItem } from '../types';
import { getAssetsFromSharePoint } from '../services/assetCatalogService';
import { getAllBankInfoByLegalEntity, getBankInfoFromSharePoint, type IBankInfoRecord } from '../services/bankInfoService';
import {
  getLowStockThresholdConfig,
  getMaxOrderConfig,
  getStartOrderConfig,
  getStopSellingConfig,
  invalidateConfigCache,
  isUserBlacklisted as checkUserBlacklisted,
  updateStartOrderConfig
} from '../services/configService';
import { isUserAdmin } from '../services/roleService';
import { getCartItemsByUser, type ICartLineRecord } from '../services/cartService';
import { sendOrderEmail } from '../services/emailService';
import { mapCartRecordsToItems } from '../mappers/cartItemMapper';
import {
  getAllTransactions,
  getTransactionsByUser,
  type IUserTransactionRecord
} from '../services/orderTransactionService';
import { useToast } from '../ToastProvider';
import { DEFAULT_LOW_STOCK_THRESHOLD, DEFAULT_MAX_ORDER } from '../constants/configDefaults';
import { LST_SAN_PHAM } from '../constants/sharePointLists';
import { mapOrderDetailToTransactionRecord, mapTransactionRecordToOrderDetail } from './orderMappers';
import type { TAdminActionLoading } from './orderActions';
import { ROUTE_PATHS } from './routePaths';

const MAX_SHAREPOINT_RETRIES: number = 5;

export type TWorkspaceTab =
  | 'register'
  | 'cart'
  | 'orders'
  | 'admin'
  | 'assets'
  | 'purchasedItems'
  | 'reconciliation'
  | 'settings';

function getTabFromPathname(pathname: string): TWorkspaceTab {
  if (pathname.indexOf(ROUTE_PATHS.cart) === 0) {
    return 'cart';
  }

  if (pathname.indexOf(ROUTE_PATHS.admin) === 0) {
    return 'admin';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminAssets) === 0) {
    return 'assets';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminPurchasedItems) === 0) {
    return 'purchasedItems';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminReconciliation) === 0) {
    return 'reconciliation';
  }

  if (pathname.indexOf(ROUTE_PATHS.adminSettings) === 0) {
    return 'settings';
  }

  if (pathname.indexOf(ROUTE_PATHS.orders) === 0) {
    return 'orders';
  }

  return 'register';
}

export interface IWorkspaceDataProps {
  userDisplayName: string;
  userEmail: string;
  spHttpClient: SPHttpClient;
  siteUrl: string;
  powerAutomateEmailUrl?: string;
}

export function useWorkspaceData(props: IWorkspaceDataProps): {
  showToast: ReturnType<typeof useToast>['showToast'];
  activeTab: TWorkspaceTab;
  transactionRecords: IUserTransactionRecord[];
  setTransactionRecords: React.Dispatch<React.SetStateAction<IUserTransactionRecord[]>>;
  adminTransactionRecords: IUserTransactionRecord[];
  setAdminTransactionRecords: React.Dispatch<React.SetStateAction<IUserTransactionRecord[]>>;
  isAdminRoleChecked: boolean;
  currentAdminOrderId: string | undefined;
  assets: IAssetItem[];
  setAssets: React.Dispatch<React.SetStateAction<IAssetItem[]>>;
  isLoadingAssets: boolean;
  assetLoadError: string;
  refreshAssets: () => Promise<IAssetItem[]>;
  reloadCatalog: () => void;
  isLoadingCart: boolean;
  cartLoadError: string;
  isLoadingOrders: boolean;
  orderLoadError: string;
  reloadOrders: () => void;
  isLoadingAdminOrders: boolean;
  adminOrderLoadError: string;
  reloadAdminOrders: () => void;
  cartItems: ICartItem[];
  refreshCart: () => Promise<ICartItem[]>;
  bankInfoMap: Record<string, IBankInfoRecord>;
  hasAdminRole: boolean;
  maxOrder: number;
  lowStockThreshold: number;
  isStopSellingEnabled: boolean;
  isUserBlacklisted: boolean;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  adminActionLoading: TAdminActionLoading;
  setAdminActionLoading: React.Dispatch<React.SetStateAction<TAdminActionLoading>>;
  isStartOrderEnabled: boolean;
  isCheckingStartOrder: boolean;
  hasCheckedStartOrder: boolean;
  isOpeningSession: boolean;
  isOpenSessionDialogVisible: boolean;
  startOrderError: string;
  startOrderSuccessMessage: string;
  setStartOrderSuccessMessage: React.Dispatch<React.SetStateAction<string>>;
  isAdminPreviewMode: boolean;
  setIsAdminPreviewMode: React.Dispatch<React.SetStateAction<boolean>>;
  canAccessWorkspace: boolean;
  orders: IOrderDetail[];
  adminOrders: IOrderDetail[];
  purchasedCount: number;
  getOrderById: (orderId: string) => IOrderDetail | undefined;
  updateTransactionStatusInState: (orderId: string, status: string) => void;
  updatePaymentStatusInState: (orderId: string, paymentStatus: string) => void;
  handlePurchaseSuccess: (orderDetail: IOrderDetail) => void;
  handleRequestOpenSession: () => void;
  handleCancelOpenSession: () => void;
  handleConfirmOpenSession: () => void;
  handleSessionChanged: (isStarted: boolean) => void;
  reloadConfig: () => void;
  reloadBankInfo: () => void;
  isAdminPreSessionMode: boolean;
  checkStartOrderStatus: () => Promise<void>;
} {
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab: TWorkspaceTab = getTabFromPathname(location.pathname);
  const currentAdminOrderId: string | undefined = matchPath(ROUTE_PATHS.adminOrderDetailPattern, location.pathname)
    ?.params.orderId;
  const [transactionRecords, setTransactionRecords] = React.useState<IUserTransactionRecord[]>([]);
  const [adminTransactionRecords, setAdminTransactionRecords] = React.useState<IUserTransactionRecord[]>([]);
  const [isAdminRoleChecked, setIsAdminRoleChecked] = React.useState<boolean>(false);
  const [assets, setAssets] = React.useState<IAssetItem[]>([]);
  const [cartLineRecords, setCartLineRecords] = React.useState<ICartLineRecord[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = React.useState<boolean>(true);
  const [assetLoadError, setAssetLoadError] = React.useState<string>('');
  const [assetReloadKey, setAssetReloadKey] = React.useState<number>(0);
  const [isLoadingCart, setIsLoadingCart] = React.useState<boolean>(true);
  const [cartLoadError, setCartLoadError] = React.useState<string>('');
  const [cartReloadKey, setCartReloadKey] = React.useState<number>(0);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState<boolean>(true);
  const [orderLoadError, setOrderLoadError] = React.useState<string>('');
  const [isLoadingAdminOrders, setIsLoadingAdminOrders] = React.useState<boolean>(true);
  const [adminOrderLoadError, setAdminOrderLoadError] = React.useState<string>('');
  const [bankInfoMap, setBankInfoMap] = React.useState<Record<string, IBankInfoRecord>>({});
  const [hasAdminRole, setHasAdminRole] = React.useState<boolean>(false);
  const [maxOrder, setMaxOrder] = React.useState<number>(DEFAULT_MAX_ORDER);
  const [lowStockThreshold, setLowStockThreshold] = React.useState<number>(DEFAULT_LOW_STOCK_THRESHOLD);
  const [isStopSellingEnabled, setIsStopSellingEnabled] = React.useState<boolean>(false);
  const [isUserBlacklisted, setIsUserBlacklisted] = React.useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState<boolean>(false);
  const [adminActionLoading, setAdminActionLoading] = React.useState<TAdminActionLoading>(undefined);
  const [isStartOrderEnabled, setIsStartOrderEnabled] = React.useState<boolean>(false);
  const [isCheckingStartOrder, setIsCheckingStartOrder] = React.useState<boolean>(true);
  const [hasCheckedStartOrder, setHasCheckedStartOrder] = React.useState<boolean>(false);
  const [isOpeningSession, setIsOpeningSession] = React.useState<boolean>(false);
  const [isOpenSessionDialogVisible, setIsOpenSessionDialogVisible] = React.useState<boolean>(false);
  const [startOrderError, setStartOrderError] = React.useState<string>('');
  const [startOrderSuccessMessage, setStartOrderSuccessMessage] = React.useState<string>('');
  const [isAdminPreviewMode, setIsAdminPreviewMode] = React.useState<boolean>(false);

  const canAccessWorkspace: boolean = isStartOrderEnabled || (hasAdminRole && isAdminPreviewMode);

  const refreshAssets = React.useCallback((): Promise<IAssetItem[]> => {
    return getAssetsFromSharePoint({
      siteUrl: props.siteUrl,
      listTitle: LST_SAN_PHAM,
      spHttpClient: props.spHttpClient
    }).then((items: IAssetItem[]): IAssetItem[] => {
      setAssets(items);
      return items;
    });
  }, [props.siteUrl, props.spHttpClient]);

  const cartItems: ICartItem[] = React.useMemo((): ICartItem[] => {
    return mapCartRecordsToItems(assets, cartLineRecords);
  }, [assets, cartLineRecords]);

  const refreshCart = React.useCallback((): Promise<ICartItem[]> => {
    return getCartItemsByUser(props.siteUrl, props.spHttpClient, props.userEmail).then(
      (records: ICartLineRecord[]): ICartItem[] => {
        setCartLineRecords(records);
        return mapCartRecordsToItems(assets, records);
      }
    );
  }, [assets, props.siteUrl, props.spHttpClient, props.userEmail]);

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

    setIsLoadingCart(true);
    setCartLoadError('');

    getCartItemsByUser(props.siteUrl, props.spHttpClient, props.userEmail)
      .then((records: ICartLineRecord[]): void => {
        setCartLineRecords(records);
        setIsLoadingCart(false);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải giỏ hàng từ SharePoint', error);
        setCartLoadError('Không tải được giỏ hàng.');
        setIsLoadingCart(false);
      });
  }, [canAccessWorkspace, cartReloadKey, isLoadingAssets, props.siteUrl, props.spHttpClient, props.userEmail]);

  const reloadOrders = React.useCallback((): void => {
    setIsLoadingOrders(true);
    setOrderLoadError('');

    getTransactionsByUser(props.siteUrl, props.spHttpClient, props.userEmail)
      .then((records: IUserTransactionRecord[]): void => {
        setTransactionRecords(records);
        setIsLoadingOrders(false);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải lịch sử giao dịch của người dùng', error);
        setOrderLoadError('Không tải được danh sách đơn hàng.');
        setIsLoadingOrders(false);
      });
  }, [props.siteUrl, props.spHttpClient, props.userEmail]);

  React.useEffect(() => {
    if (!canAccessWorkspace) {
      setTransactionRecords([]);
      return;
    }

    reloadOrders();
  }, [canAccessWorkspace, reloadOrders]);

  React.useEffect(() => {
    isUserAdmin(props.siteUrl, props.spHttpClient, props.userEmail)
      .then((result: boolean): void => {
        setHasAdminRole(result);
        setIsAdminRoleChecked(true);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể kiểm tra quyền admin', error);
        setHasAdminRole(false);
        setIsAdminRoleChecked(true);
      });
  }, [props.siteUrl, props.spHttpClient, props.userEmail]);

  const reloadAdminOrders = React.useCallback((): void => {
    setIsLoadingAdminOrders(true);
    setAdminOrderLoadError('');

    getAllTransactions(props.siteUrl, props.spHttpClient)
      .then((records: IUserTransactionRecord[]): void => {
        setAdminTransactionRecords(records);
        setIsLoadingAdminOrders(false);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải danh sách giao dịch admin', error);
        setAdminOrderLoadError('Không tải được danh sách giao dịch.');
        setIsLoadingAdminOrders(false);
      });
  }, [props.siteUrl, props.spHttpClient]);

  React.useEffect(() => {
    if (!canAccessWorkspace || !hasAdminRole) {
      setAdminTransactionRecords([]);
      return;
    }

    if (
      activeTab !== 'admin' &&
      activeTab !== 'assets' &&
      activeTab !== 'purchasedItems' &&
      activeTab !== 'reconciliation' &&
      activeTab !== 'settings'
    ) {
      return;
    }

    reloadAdminOrders();
  }, [activeTab, canAccessWorkspace, hasAdminRole, reloadAdminOrders]);

  const reloadBankInfo = React.useCallback((): void => {
    getAllBankInfoByLegalEntity(props.siteUrl, props.spHttpClient)
      .then((records: Record<string, IBankInfoRecord>) => {
        if (Object.keys(records).length) {
          setBankInfoMap(records);
        } else {
          return getBankInfoFromSharePoint(props.siteUrl, props.spHttpClient).then(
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
        getBankInfoFromSharePoint(props.siteUrl, props.spHttpClient)
          .then((record: IBankInfoRecord | undefined): void => {
            if (record) {
              setBankInfoMap({ '': record });
            }
          })
          .catch((): void => {
            // silent
          });
      });
  }, [props.siteUrl, props.spHttpClient]);

  React.useEffect(() => {
    if (!canAccessWorkspace) {
      setBankInfoMap({});
      return;
    }

    reloadBankInfo();
  }, [canAccessWorkspace, reloadBankInfo]);

  const reloadConfig = React.useCallback((): void => {
    getMaxOrderConfig(props.siteUrl, props.spHttpClient)
      .then((value: number): void => {
        setMaxOrder(value);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình MaxOrder', error);
      });

    getLowStockThresholdConfig(props.siteUrl, props.spHttpClient)
      .then((value: number): void => {
        setLowStockThreshold(value);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình LowStockThreshold', error);
      });

    getStopSellingConfig(props.siteUrl, props.spHttpClient)
      .then((isEnabled: boolean): void => {
        setIsStopSellingEnabled(isEnabled);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình StopSelling', error);
        setIsStopSellingEnabled(false);
      });

    checkUserBlacklisted(props.siteUrl, props.spHttpClient, props.userEmail)
      .then((isBlacklisted: boolean): void => {
        setIsUserBlacklisted(isBlacklisted);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình BlackListUser', error);
        setIsUserBlacklisted(false);
      });
  }, [props.siteUrl, props.spHttpClient, props.userEmail]);

  React.useEffect(() => {
    if (canAccessWorkspace) {
      reloadConfig();
    }
  }, [canAccessWorkspace, reloadConfig]);

  React.useEffect(() => {
    if (isStartOrderEnabled) {
      setIsAdminPreviewMode(false);
    }
  }, [isStartOrderEnabled]);

  const checkStartOrderStatus = React.useCallback((): Promise<void> => {
    setIsCheckingStartOrder(true);
    setStartOrderError('');
    // Cấu hình được cache 60 giây: bỏ cache để nút "Kiểm tra lại" đọc đúng giá trị mới nhất.
    invalidateConfigCache(props.siteUrl);

    return getStartOrderConfig(props.siteUrl, props.spHttpClient)
      .then((isEnabled: boolean): void => {
        setIsStartOrderEnabled(isEnabled);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể tải cấu hình StartOrder', error);
        setIsStartOrderEnabled(false);
        setStartOrderError('Không thể kiểm tra trạng thái phiên thanh lý. Vui lòng thử lại.');
      })
      .then((): void => {
        setIsCheckingStartOrder(false);
        setHasCheckedStartOrder(true);
      });
  }, [props.siteUrl, props.spHttpClient]);

  React.useEffect(() => {
    checkStartOrderStatus().then((): void => undefined, (): void => undefined);
  }, [checkStartOrderStatus]);

  const orders: IOrderDetail[] = React.useMemo((): IOrderDetail[] => {
    return transactionRecords
      .map((record: IUserTransactionRecord): IOrderDetail => {
        return mapTransactionRecordToOrderDetail(record, assets, bankInfoMap);
      })
      .sort((left: IOrderDetail, right: IOrderDetail): number => right.purchaseDate.localeCompare(left.purchaseDate));
  }, [assets, bankInfoMap, transactionRecords]);

  const adminOrders: IOrderDetail[] = React.useMemo((): IOrderDetail[] => {
    return adminTransactionRecords
      .map((record: IUserTransactionRecord): IOrderDetail => {
        return mapTransactionRecordToOrderDetail(record, assets, bankInfoMap);
      })
      .sort((left: IOrderDetail, right: IOrderDetail): number => right.purchaseDate.localeCompare(left.purchaseDate));
  }, [adminTransactionRecords, assets, bankInfoMap]);

  const purchasedCount: number = React.useMemo((): number => {
    return transactionRecords.reduce((total: number, record: IUserTransactionRecord): number => {
      return total + record.totalQuantity;
    }, 0);
  }, [transactionRecords]);

  const getOrderById = React.useCallback(
    (orderId: string): IOrderDetail | undefined => {
      const matchedOrder: IOrderDetail[] = adminOrders.filter((order: IOrderDetail) => order.orderId === orderId);
      return matchedOrder.length ? matchedOrder[0] : undefined;
    },
    [adminOrders]
  );

  const updateTransactionStatusInState = React.useCallback((orderId: string, status: string): void => {
    setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, status };
      });
    });
    setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, status };
      });
    });
  }, []);

  const updatePaymentStatusInState = React.useCallback((orderId: string, paymentStatus: string): void => {
    setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, paymentStatus };
      });
    });
    setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
      return prevRecords.map((record: IUserTransactionRecord): IUserTransactionRecord => {
        if (record.orderId !== orderId) {
          return record;
        }

        return { ...record, paymentStatus };
      });
    });
  }, []);

  const handlePurchaseSuccess = React.useCallback(
    (orderDetail: IOrderDetail): void => {
      const nextRecord: IUserTransactionRecord = mapOrderDetailToTransactionRecord(orderDetail, props.userEmail);

      setTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
        return [nextRecord].concat(prevRecords);
      });
      setAdminTransactionRecords((prevRecords: IUserTransactionRecord[]): IUserTransactionRecord[] => {
        return [nextRecord].concat(prevRecords);
      });
      sendOrderEmail(props.powerAutomateEmailUrl, 'TaoDonHang', props.userEmail, orderDetail);
      navigate(ROUTE_PATHS.orderDetail(orderDetail.orderId));
    },
    [navigate, props.powerAutomateEmailUrl, props.userEmail]
  );

  const handleRequestOpenSession = React.useCallback((): void => {
    if (!hasAdminRole || isOpeningSession || isCheckingStartOrder) {
      return;
    }

    setIsOpenSessionDialogVisible(true);
  }, [hasAdminRole, isCheckingStartOrder, isOpeningSession]);

  const handleCancelOpenSession = React.useCallback((): void => {
    if (isOpeningSession) {
      return;
    }

    setIsOpenSessionDialogVisible(false);
  }, [isOpeningSession]);

  const handleConfirmOpenSession = React.useCallback((): void => {
    if (!hasAdminRole || isOpeningSession) {
      return;
    }

    setIsOpeningSession(true);
    setStartOrderError('');

    updateStartOrderConfig(props.siteUrl, props.spHttpClient, true)
      .then((): Promise<void> => {
        setStartOrderSuccessMessage('Phiên thanh lý đã được mở thành công cho toàn hệ thống.');
        showToast('Đã mở phiên thanh lý thành công.', 'success');
        return checkStartOrderStatus();
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể mở phiên thanh lý', error);
        setStartOrderError('Không thể mở phiên thanh lý. Vui lòng thử lại.');
      })
      .then((): void => {
        setIsOpenSessionDialogVisible(false);
        setIsOpeningSession(false);
      })
      .catch((): void => undefined);
  }, [checkStartOrderStatus, hasAdminRole, isOpeningSession, props.siteUrl, props.spHttpClient, showToast]);

  /** Sau khi admin mở hoặc đóng phiên từ màn Cấu hình. */
  const handleSessionChanged = React.useCallback(
    (isStarted: boolean): void => {
      setStartOrderSuccessMessage('');
      if (!isStarted) {
        // Giữ admin ở lại app thay vì bị đưa ra màn chờ.
        setIsAdminPreviewMode(true);
      }
      setIsStartOrderEnabled(isStarted);
    },
    []
  );

  const isAdminPreSessionMode: boolean = !isStartOrderEnabled && hasAdminRole && isAdminPreviewMode;

  return {
    showToast,
    activeTab,
    transactionRecords,
    setTransactionRecords,
    adminTransactionRecords,
    setAdminTransactionRecords,
    isAdminRoleChecked,
    currentAdminOrderId,
    assets,
    setAssets,
    isLoadingAssets,
    assetLoadError,
    refreshAssets,
    reloadCatalog,
    isLoadingCart,
    cartLoadError,
    isLoadingOrders,
    orderLoadError,
    reloadOrders,
    isLoadingAdminOrders,
    adminOrderLoadError,
    reloadAdminOrders,
    cartItems,
    refreshCart,
    bankInfoMap,
    hasAdminRole,
    maxOrder,
    lowStockThreshold,
    isStopSellingEnabled,
    isUserBlacklisted,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    adminActionLoading,
    setAdminActionLoading,
    isStartOrderEnabled,
    isCheckingStartOrder,
    hasCheckedStartOrder,
    isOpeningSession,
    isOpenSessionDialogVisible,
    startOrderError,
    startOrderSuccessMessage,
    setStartOrderSuccessMessage,
    isAdminPreviewMode,
    setIsAdminPreviewMode,
    canAccessWorkspace,
    orders,
    adminOrders,
    purchasedCount,
    getOrderById,
    updateTransactionStatusInState,
    updatePaymentStatusInState,
    handlePurchaseSuccess,
    handleRequestOpenSession,
    handleCancelOpenSession,
    handleConfirmOpenSession,
    handleSessionChanged,
    reloadConfig,
    reloadBankInfo,
    isAdminPreSessionMode,
    checkStartOrderStatus
  };
}
