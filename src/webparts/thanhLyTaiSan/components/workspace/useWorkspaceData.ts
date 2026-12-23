import * as React from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { mapOrderDetailToTransactionRecord, mapTransactionRecordToOrderDetail } from '../domain/orderMappers';
import { sendOrderEmail } from '../services/emailService';
import { useToast } from '../ToastProvider';
import type { IOrderDetail, IUserTransactionRecord } from '../types';
import type { TAdminActionLoading } from './orderActions';
import { ROUTE_PATHS } from './routePaths';
import { useCatalog, type ICatalog } from './useCatalog';
import { useOrderRecords, type IOrderRecords } from './useOrderRecords';
import { useSession, type ISession, type IWorkspaceAccess } from './useSession';
import { useSystemConfig, type ISystemConfig } from './useSystemConfig';
import { getTabFromPathname } from './workspaceTab';

export interface IWorkspaceDataProps extends IWorkspaceAccess {
  userDisplayName: string;
  powerAutomateEmailUrl?: string;
}

export interface IWorkspaceData extends ISession, ICatalog, IOrderRecords, ISystemConfig {
  showToast: ReturnType<typeof useToast>['showToast'];
  currentAdminOrderId: string | undefined;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  adminActionLoading: TAdminActionLoading;
  setAdminActionLoading: React.Dispatch<React.SetStateAction<TAdminActionLoading>>;
  orders: IOrderDetail[];
  adminOrders: IOrderDetail[];
  purchasedCount: number;
  getOrderById: (orderId: string) => IOrderDetail | undefined;
  handlePurchaseSuccess: (orderDetail: IOrderDetail) => void;
}

/** Ghép các nhóm dữ liệu của app thành một nguồn cho shell và các trang. */
export function useWorkspaceData(props: IWorkspaceDataProps): IWorkspaceData {
  const { siteUrl, spHttpClient, userEmail } = props;
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const currentAdminOrderId: string | undefined = matchPath(ROUTE_PATHS.adminOrderDetailPattern, location.pathname)
    ?.params.orderId;
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState<boolean>(false);
  const [adminActionLoading, setAdminActionLoading] = React.useState<TAdminActionLoading>(undefined);

  const session: ISession = useSession({ siteUrl, spHttpClient, userEmail });
  const { canAccessWorkspace, hasAdminRole } = session;
  const catalog: ICatalog = useCatalog({ siteUrl, spHttpClient, userEmail, canAccessWorkspace });
  const orderRecords: IOrderRecords = useOrderRecords({
    siteUrl,
    spHttpClient,
    userEmail,
    canAccessWorkspace,
    hasAdminRole,
    activeTab: getTabFromPathname(location.pathname)
  });
  const systemConfig: ISystemConfig = useSystemConfig({ siteUrl, spHttpClient, userEmail, canAccessWorkspace });
  const { assets } = catalog;
  const { bankInfoMap } = systemConfig;
  const { transactionRecords, adminTransactionRecords, setTransactionRecords, setAdminTransactionRecords } = orderRecords;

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
    [navigate, props.powerAutomateEmailUrl, props.userEmail, setAdminTransactionRecords, setTransactionRecords]
  );

  return {
    ...session,
    ...catalog,
    ...orderRecords,
    ...systemConfig,
    showToast,
    currentAdminOrderId,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    adminActionLoading,
    setAdminActionLoading,
    orders,
    adminOrders,
    purchasedCount,
    getOrderById,
    handlePurchaseSuccess
  };
}
