import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AppButton, ConfirmDialog, LoadingState, NoticeBanner } from './common';
import { MAG_MEDIA_QUERIES } from './constants/breakpoints';
import { useMediaQuery } from './hooks/useMediaQuery';
import { LoadingOverlay } from './LoadingOverlay';
import styles from './OrderWorkspace.module.scss';
import type { ICartItem } from './types';
import { WaitingLiquidationPage } from './WaitingLiquidationPage';
import { MobileAppBar, MobileBottomNav } from './workspace/MobileNavigation';
import type { TAdminActionLoading } from './workspace/orderActions';
import { useOrderActions, type IOrderActions } from './workspace/useOrderActions';
import { useWorkspaceData, type IWorkspaceData } from './workspace/useWorkspaceData';
import { WorkspaceCatalogContext } from './workspace/workspaceContexts';
import { WorkspaceRoutes } from './workspace/WorkspaceRoutes';
import { WorkspaceSidebar } from './workspace/WorkspaceSidebar';

const ACTION_LOADING_MESSAGES: Record<Exclude<TAdminActionLoading, undefined>, string> = {
  payment: 'Đang xác nhận thanh toán...',
  handover: 'Đang xác nhận bàn giao...',
  edit: 'Đang sửa đơn hàng...',
  delete: 'Đang xóa đơn hàng...'
};

export interface IOrderWorkspaceProps {
  userDisplayName: string;
  userEmail: string;
  userPhotoUrl?: string;
  spHttpClient: SPHttpClient;
  siteUrl: string;
  powerAutomateEmailUrl?: string;
}

export function OrderWorkspace(props: IOrderWorkspaceProps): React.ReactElement {
  const workspace: IWorkspaceData = useWorkspaceData(props);
  const isMobile: boolean = useMediaQuery(MAG_MEDIA_QUERIES.mobile);
  const isAboveTablet: boolean = useMediaQuery(MAG_MEDIA_QUERIES.aboveTablet);
  const actions: IOrderActions = useOrderActions({
    siteUrl: props.siteUrl,
    spHttpClient: props.spHttpClient,
    powerAutomateEmailUrl: props.powerAutomateEmailUrl,
    workspace
  });

  const catalogContextValue = React.useMemo(
    () => ({
      assets: workspace.assets,
      cartItems: workspace.cartItems,
      refreshAssets: workspace.refreshAssets,
      refreshCart: workspace.refreshCart
    }),
    [workspace.assets, workspace.cartItems, workspace.refreshAssets, workspace.refreshCart]
  );

  const cartCount: number = workspace.cartItems.reduce((sum: number, item: ICartItem) => sum + item.quantity, 0);

  if (!workspace.canAccessWorkspace && !workspace.hasCheckedStartOrder) {
    return (
      <div className={styles.checking}>
        <LoadingState message="Đang kiểm tra phiên thanh lý..." />
      </div>
    );
  }

  if (!workspace.canAccessWorkspace) {
    return (
      <WaitingLiquidationPage
        isAdmin={workspace.hasAdminRole}
        isCheckingStatus={workspace.isCheckingStartOrder}
        isOpeningSession={workspace.isOpeningSession}
        isConfirmDialogOpen={workspace.isOpenSessionDialogVisible}
        errorMessage={workspace.startOrderError}
        onRetry={(): void => {
          if (workspace.isCheckingStartOrder || workspace.isOpeningSession) {
            return;
          }
          workspace.checkStartOrderStatus().then((): void => undefined, (): void => undefined);
        }}
        onRequestOpenSession={workspace.handleRequestOpenSession}
        onCancelOpenSession={workspace.handleCancelOpenSession}
        onConfirmOpenSession={workspace.handleConfirmOpenSession}
        onEnterAdminPreview={
          workspace.hasAdminRole
            ? (): void => {
                workspace.setIsAdminPreviewMode(true);
              }
            : undefined
        }
      />
    );
  }

  return (
    <WorkspaceCatalogContext.Provider value={catalogContextValue}>
    <div className={styles.workspace}>
      {isMobile && (
        <MobileAppBar
          userDisplayName={props.userDisplayName}
          userEmail={props.userEmail}
          userPhotoUrl={props.userPhotoUrl}
        />
      )}
      {workspace.isAdminPreSessionMode && (
        <div className={styles.bannerRow}>
          <NoticeBanner variant="warning" className={styles.bannerInline}>
            Phiên thanh lý chưa mở cho nhân viên. Bạn đang thao tác với quyền Admin — đơn hàng sẽ trừ tồn kho bình thường.
          </NoticeBanner>
          <div className={styles.adminPreSessionActions}>
            <AppButton
              variant="secondary"
              onClick={workspace.handleRequestOpenSession}
              disabled={workspace.isOpeningSession || workspace.isCheckingStartOrder}
            >
              Mở phiên thanh lý
            </AppButton>
          </div>
        </div>
      )}
      {!!workspace.startOrderSuccessMessage && (
        <div className={styles.bannerRow}>
          <NoticeBanner variant="success">{workspace.startOrderSuccessMessage}</NoticeBanner>
        </div>
      )}
      <LoadingOverlay
        visible={workspace.adminActionLoading !== undefined}
        message={
          workspace.adminActionLoading ? ACTION_LOADING_MESSAGES[workspace.adminActionLoading] : ''
        }
      />
      <div className={styles.layout}>
        {!isMobile && (
          <WorkspaceSidebar
            isSidebarCollapsed={workspace.isSidebarCollapsed || !isAboveTablet}
            canToggleCollapse={isAboveTablet}
            hasAdminRole={workspace.hasAdminRole}
            cartCount={cartCount}
            ordersCount={workspace.orders.length}
            adminOrdersCount={workspace.adminOrders.length}
            userDisplayName={props.userDisplayName}
            userEmail={props.userEmail}
            userPhotoUrl={props.userPhotoUrl}
            onToggleCollapse={(): void => {
              workspace.setIsSidebarCollapsed((prevState: boolean) => !prevState);
            }}
          />
        )}

        <div className={styles.content}>
          <WorkspaceRoutes
            userDisplayName={props.userDisplayName}
            userEmail={props.userEmail}
            spHttpClient={props.spHttpClient}
            siteUrl={props.siteUrl}
            workspace={workspace}
            actions={actions}
          />
        </div>
      </div>
      {isMobile && (
        <MobileBottomNav
          hasAdminRole={workspace.hasAdminRole}
          cartCount={cartCount}
          ordersCount={workspace.orders.length}
          adminOrdersCount={workspace.adminOrders.length}
        />
      )}
      <ConfirmDialog
        isOpen={workspace.isAdminPreSessionMode && workspace.isOpenSessionDialogVisible}
        title="Xác nhận mở phiên thanh lý"
        isBlocking={workspace.isOpeningSession}
        onDismiss={workspace.handleCancelOpenSession}
        secondaryAction={{
          label: 'Hủy',
          onClick: workspace.handleCancelOpenSession,
          disabled: workspace.isOpeningSession
        }}
        primaryAction={{
          label: 'Xác nhận',
          loadingLabel: 'Đang mở phiên...',
          onClick: workspace.handleConfirmOpenSession,
          disabled: workspace.isOpeningSession
        }}
      >
        Bạn có chắc chắn muốn mở phiên thanh lý cho toàn hệ thống không?
      </ConfirmDialog>
    </div>
    </WorkspaceCatalogContext.Provider>
  );
}
