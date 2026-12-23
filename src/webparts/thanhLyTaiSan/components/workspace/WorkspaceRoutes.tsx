import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AssetLiquidationPage } from '../AssetLiquidationPage';
import { DataGate } from '../common';
import type { IAssetItem, IOrderDetail, IOrderItem } from '../types';
import { OrderDetailRoute } from './OrderDetailRoute';
import { LazyTabFallback, RequireAdmin } from './RequireAdmin';
import { ROUTE_PATHS, createReturnLocationState } from './routePaths';
import type { IOrderActions } from './useOrderActions';
import type { IWorkspaceData } from './useWorkspaceData';

const CartPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'cart-page' */ '../CartPage');
  return { default: module.CartPage };
});

const AdminTransactionPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-transaction-page' */ '../orderDetail/AdminTransactionPage');
  return { default: module.AdminTransactionPage };
});

const AdminAssetMonitorPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-asset-monitor-page' */ '../orderDetail/AdminAssetMonitorPage');
  return { default: module.AdminAssetMonitorPage };
});

const AdminAuditLogPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-audit-log-page' */ '../orderDetail/AdminAuditLogPage');
  return { default: module.AdminAuditLogPage };
});

const AdminPurchasedItemsPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-purchased-items-page' */ '../orderDetail/AdminPurchasedItemsPage');
  return { default: module.AdminPurchasedItemsPage };
});

const AdminPaymentReconciliationPage = React.lazy(async () => {
  const module = await import(
    /* webpackChunkName: 'admin-payment-reconciliation-page' */ '../orderDetail/AdminPaymentReconciliationPage'
  );
  return { default: module.AdminPaymentReconciliationPage };
});

const AdminSettingsPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'admin-settings-page' */ '../orderDetail/AdminSettingsPage');
  return { default: module.AdminSettingsPage };
});

const OrderListPage = React.lazy(async () => {
  const module = await import(/* webpackChunkName: 'order-list-page' */ '../orderDetail/OrderListPage');
  return { default: module.OrderListPage };
});

export interface IWorkspaceRoutesProps {
  userDisplayName: string;
  userEmail: string;
  spHttpClient: SPHttpClient;
  siteUrl: string;
  workspace: IWorkspaceData;
  actions: IOrderActions;
}

export function WorkspaceRoutes(props: IWorkspaceRoutesProps): React.ReactElement {
  const { workspace, actions } = props;
  const navigate = useNavigate();
  const workspaceLocation = useLocation();

  const openBuyerOrder = React.useCallback(
    (order: IOrderDetail): void => {
      navigate(ROUTE_PATHS.orderDetail(order.orderId));
    },
    [navigate]
  );

  const openAdminOrder = React.useCallback(
    (order: IOrderDetail): void => {
      navigate(ROUTE_PATHS.adminOrderDetail(order.orderId), {
        state: createReturnLocationState(workspaceLocation.pathname, workspaceLocation.search)
      });
    },
    [navigate, workspaceLocation.pathname, workspaceLocation.search]
  );

  const openRegister = React.useCallback((): void => {
    navigate(ROUTE_PATHS.register);
  }, [navigate]);

  const legalEntities: string[] = React.useMemo((): string[] => {
    const entities: string[] = workspace.assets.map((asset: IAssetItem) => asset.legalEntity);
    workspace.adminOrders.forEach((order: IOrderDetail): void => {
      order.items.forEach((item: IOrderItem): void => {
        entities.push(item.legalEntity);
      });
    });
    return entities
      .filter((entity: string, index: number) => !!entity && entities.indexOf(entity) === index)
      .sort((left: string, right: string): number => left.localeCompare(right, 'vi'));
  }, [workspace.adminOrders, workspace.assets]);

  return (
    <React.Suspense fallback={<LazyTabFallback />}>
      <Routes>
        <Route index element={<Navigate to={ROUTE_PATHS.register} replace />} />
        <Route
          path={ROUTE_PATHS.register}
          element={
            <AssetLiquidationPage
              userDisplayName={props.userDisplayName}
              userEmail={props.userEmail}
              spHttpClient={props.spHttpClient}
              siteUrl={props.siteUrl}
              purchasedCount={workspace.purchasedCount}
              maxOrder={workspace.maxOrder}
              isStopSellingEnabled={workspace.isStopSellingEnabled}
              isUserBlacklisted={workspace.isUserBlacklisted}
              assets={workspace.assets}
              isLoadingAssets={workspace.isLoadingAssets}
              assetLoadError={workspace.assetLoadError}
              cartItems={workspace.cartItems}
              onRefreshCart={workspace.refreshCart}
              onAssetsRefresh={workspace.refreshAssets}
              onRetryLoadAssets={workspace.reloadCatalog}
              onPurchaseSuccess={workspace.handlePurchaseSuccess}
            />
          }
        />
        <Route
          path={ROUTE_PATHS.cart}
          element={
            <CartPage
              userDisplayName={props.userDisplayName}
              userEmail={props.userEmail}
              spHttpClient={props.spHttpClient}
              siteUrl={props.siteUrl}
              purchasedCount={workspace.purchasedCount}
              maxOrder={workspace.maxOrder}
              isUserBlacklisted={workspace.isUserBlacklisted}
              assets={workspace.assets}
              isLoading={workspace.isLoadingAssets || workspace.isLoadingCart}
              loadError={workspace.assetLoadError || workspace.cartLoadError}
              onRetryLoad={workspace.reloadCatalog}
              onBrowseAssets={openRegister}
              cartItems={workspace.cartItems}
              onRefreshCart={workspace.refreshCart}
              onAssetsRefresh={workspace.refreshAssets}
              onPurchaseSuccess={workspace.handlePurchaseSuccess}
            />
          }
        />
        <Route
          path={ROUTE_PATHS.orders}
          element={
            <DataGate
              isLoading={workspace.isLoadingOrders}
              errorMessage={workspace.orderLoadError}
              hasData={workspace.orders.length > 0}
              loadingMessage="Đang tải đơn hàng..."
              onRetry={workspace.reloadOrders}
            >
              <OrderListPage
                orders={workspace.orders}
                onOpenOrder={openBuyerOrder}
                onBrowseAssets={openRegister}
              />
            </DataGate>
          }
        />
        <Route
          path={ROUTE_PATHS.orderDetailPattern}
          element={
            <OrderDetailRoute
              orders={workspace.orders}
              isAdmin={workspace.hasAdminRole}
              isActionProcessing={workspace.adminActionLoading !== undefined}
              fallbackPath={ROUTE_PATHS.orders}
              isLoading={workspace.isLoadingOrders}
              loadError={workspace.orderLoadError}
              onRetry={workspace.reloadOrders}
              onConfirmPayment={actions.handleConfirmPayment}
              onConfirmHandover={actions.handleConfirmHandover}
            />
          }
        />
        <Route
          path={ROUTE_PATHS.adminAssets}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <DataGate
                isLoading={workspace.isLoadingAssets}
                errorMessage={workspace.assetLoadError}
                hasData={workspace.assets.length > 0}
                loadingMessage="Đang tải tài sản..."
                onRetry={workspace.reloadCatalog}
              >
                <DataGate
                  isLoading={workspace.isLoadingAdminOrders}
                  errorMessage={workspace.adminOrderLoadError}
                  hasData={workspace.adminOrders.length > 0 || !!workspace.adminOrderLoadError}
                  loadingMessage="Đang tải giao dịch..."
                  onRetry={workspace.reloadAdminOrders}
                >
                  <AdminAssetMonitorPage
                    siteUrl={props.siteUrl}
                    spHttpClient={props.spHttpClient}
                    assets={workspace.assets}
                    transactions={workspace.adminTransactionRecords}
                    lowStockThreshold={workspace.lowStockThreshold}
                    onOpenOrder={openAdminOrder}
                    onAssetsRefresh={workspace.refreshAssets}
                  />
                </DataGate>
              </DataGate>
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.admin}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <DataGate
                isLoading={workspace.isLoadingAdminOrders}
                errorMessage={workspace.adminOrderLoadError}
                hasData={workspace.adminOrders.length > 0}
                loadingMessage="Đang tải giao dịch..."
                onRetry={workspace.reloadAdminOrders}
              >
                <AdminTransactionPage
                  orders={workspace.adminOrders}
                  onOpenOrder={openAdminOrder}
                  onConfirmBulkPayment={actions.handleConfirmBulkPayment}
                  onConfirmBulkHandover={actions.handleConfirmBulkHandover}
                  onDeleteOrders={actions.handleDeleteOrders}
                  isProcessing={workspace.adminActionLoading !== undefined}
                />
              </DataGate>
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.adminPurchasedItems}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <DataGate
                isLoading={workspace.isLoadingAdminOrders}
                errorMessage={workspace.adminOrderLoadError}
                hasData={workspace.adminOrders.length > 0}
                loadingMessage="Đang tải sản phẩm đã mua..."
                onRetry={workspace.reloadAdminOrders}
              >
                <AdminPurchasedItemsPage orders={workspace.adminOrders} onOpenOrder={openAdminOrder} />
              </DataGate>
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.adminReconciliation}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <DataGate
                isLoading={workspace.isLoadingAdminOrders}
                errorMessage={workspace.adminOrderLoadError}
                hasData={workspace.adminOrders.length > 0}
                loadingMessage="Đang tải đơn hàng..."
                onRetry={workspace.reloadAdminOrders}
              >
                <AdminPaymentReconciliationPage
                  siteUrl={props.siteUrl}
                  spHttpClient={props.spHttpClient}
                  orders={workspace.adminOrders}
                  bankInfoMap={workspace.bankInfoMap}
                  isProcessing={workspace.adminActionLoading !== undefined}
                  onConfirm={actions.handleConfirmReconciledPayments}
                  onOpenOrder={openAdminOrder}
                />
              </DataGate>
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.adminAuditLog}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <AdminAuditLogPage siteUrl={props.siteUrl} spHttpClient={props.spHttpClient} />
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.adminSettings}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <AdminSettingsPage
                siteUrl={props.siteUrl}
                spHttpClient={props.spHttpClient}
                assets={workspace.assets}
                legalEntities={legalEntities}
                onConfigChanged={workspace.reloadConfig}
                onSessionChanged={workspace.handleSessionChanged}
                onBankAccountsChanged={workspace.reloadBankInfo}
              />
            </RequireAdmin>
          }
        />
        <Route
          path={ROUTE_PATHS.adminOrderDetailPattern}
          element={
            <RequireAdmin hasAdminRole={workspace.hasAdminRole} isChecked={workspace.isAdminRoleChecked}>
              <OrderDetailRoute
                orders={workspace.adminOrders}
                isAdmin={workspace.hasAdminRole}
                isActionProcessing={workspace.adminActionLoading !== undefined}
                fallbackPath={ROUTE_PATHS.admin}
                isLoading={workspace.isLoadingAdminOrders}
                loadError={workspace.adminOrderLoadError}
                onRetry={workspace.reloadAdminOrders}
                onConfirmPayment={actions.handleConfirmPayment}
                onConfirmHandover={actions.handleConfirmHandover}
                onEditOrder={actions.handleEditOrder}
              />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to={ROUTE_PATHS.register} replace />} />
      </Routes>
    </React.Suspense>
  );
}
