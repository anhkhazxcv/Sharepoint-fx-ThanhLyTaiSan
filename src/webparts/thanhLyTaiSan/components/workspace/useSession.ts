import * as React from 'react';
import type { SPHttpClient } from '@microsoft/sp-http';
import { getStartOrderConfig, invalidateConfigCache, updateStartOrderConfig } from '../services/configService';
import { isUserAdmin } from '../services/roleService';
import { useToast } from '../ToastProvider';

export interface IWorkspaceAccess {
  siteUrl: string;
  spHttpClient: SPHttpClient;
  userEmail: string;
}

export interface ISession {
  hasAdminRole: boolean;
  isAdminRoleChecked: boolean;
  isStartOrderEnabled: boolean;
  isCheckingStartOrder: boolean;
  hasCheckedStartOrder: boolean;
  isOpeningSession: boolean;
  isOpenSessionDialogVisible: boolean;
  startOrderError: string;
  startOrderSuccessMessage: string;
  isAdminPreviewMode: boolean;
  setIsAdminPreviewMode: React.Dispatch<React.SetStateAction<boolean>>;
  canAccessWorkspace: boolean;
  isAdminPreSessionMode: boolean;
  handleRequestOpenSession: () => void;
  handleCancelOpenSession: () => void;
  handleConfirmOpenSession: () => void;
  handleSessionChanged: (isStarted: boolean) => void;
  checkStartOrderStatus: () => Promise<void>;
}

/** Quyền admin và trạng thái phiên thanh lý: quyết định ai vào được app. */
export function useSession(options: IWorkspaceAccess): ISession {
  const { showToast } = useToast();
  const [hasAdminRole, setHasAdminRole] = React.useState<boolean>(false);
  const [isAdminRoleChecked, setIsAdminRoleChecked] = React.useState<boolean>(false);
  const [isStartOrderEnabled, setIsStartOrderEnabled] = React.useState<boolean>(false);
  const [isCheckingStartOrder, setIsCheckingStartOrder] = React.useState<boolean>(true);
  const [hasCheckedStartOrder, setHasCheckedStartOrder] = React.useState<boolean>(false);
  const [isOpeningSession, setIsOpeningSession] = React.useState<boolean>(false);
  const [isOpenSessionDialogVisible, setIsOpenSessionDialogVisible] = React.useState<boolean>(false);
  const [startOrderError, setStartOrderError] = React.useState<string>('');
  const [startOrderSuccessMessage, setStartOrderSuccessMessage] = React.useState<string>('');
  const [isAdminPreviewMode, setIsAdminPreviewMode] = React.useState<boolean>(false);
  const canAccessWorkspace: boolean = isStartOrderEnabled || (hasAdminRole && isAdminPreviewMode);

  React.useEffect(() => {
    isUserAdmin(options.siteUrl, options.spHttpClient, options.userEmail)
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
  }, [options.siteUrl, options.spHttpClient, options.userEmail]);

  React.useEffect(() => {
    if (isStartOrderEnabled) {
      setIsAdminPreviewMode(false);
    }
  }, [isStartOrderEnabled]);

  const checkStartOrderStatus = React.useCallback((): Promise<void> => {
    setIsCheckingStartOrder(true);
    setStartOrderError('');
    // Cấu hình được cache 60 giây: bỏ cache để nút "Kiểm tra lại" đọc đúng giá trị mới nhất.
    invalidateConfigCache(options.siteUrl);

    return getStartOrderConfig(options.siteUrl, options.spHttpClient)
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
  }, [options.siteUrl, options.spHttpClient]);

  React.useEffect(() => {
    checkStartOrderStatus().then((): void => undefined, (): void => undefined);
  }, [checkStartOrderStatus]);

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

    updateStartOrderConfig(options.siteUrl, options.spHttpClient, true)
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
  }, [checkStartOrderStatus, hasAdminRole, isOpeningSession, options.siteUrl, options.spHttpClient, showToast]);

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
    hasAdminRole,
    isAdminRoleChecked,
    isStartOrderEnabled,
    isCheckingStartOrder,
    hasCheckedStartOrder,
    isOpeningSession,
    isOpenSessionDialogVisible,
    startOrderError,
    startOrderSuccessMessage,
    isAdminPreviewMode,
    setIsAdminPreviewMode,
    canAccessWorkspace,
    isAdminPreSessionMode,
    handleRequestOpenSession,
    handleCancelOpenSession,
    handleConfirmOpenSession,
    handleSessionChanged,
    checkStartOrderStatus
  };
}
