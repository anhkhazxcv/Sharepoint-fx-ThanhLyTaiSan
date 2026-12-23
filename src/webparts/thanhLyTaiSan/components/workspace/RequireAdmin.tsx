import * as React from 'react';
import { Navigate } from 'react-router-dom';
import { LoadingOverlay } from '../LoadingOverlay';
import { ROUTE_PATHS } from './routePaths';

export function LazyTabFallback(): React.ReactElement {
  return <LoadingOverlay visible message="Đang tải nội dung..." />;
}

export interface IRequireAdminProps {
  hasAdminRole: boolean;
  isChecked: boolean;
  children: React.ReactElement;
}

export function RequireAdmin(props: IRequireAdminProps): React.ReactElement {
  if (!props.isChecked) {
    return <LazyTabFallback />;
  }

  if (!props.hasAdminRole) {
    return <Navigate to={ROUTE_PATHS.orders} replace />;
  }

  return props.children;
}
