import * as React from 'react';
import { HANDOVER_STATUS, PAYMENT_STATUS } from '../constants/orderStatus';
import type { TStatusBadgeVariant } from '../types';
import {
  StatusDangerIcon,
  StatusNeutralIcon,
  StatusSuccessIcon,
  StatusWarningIcon,
  type IMagIconProps
} from '../MagIcons';
import styles from './StatusBadge.module.scss';

export interface IStatusBadgeProps {
  label: string;
  variant?: TStatusBadgeVariant;
  className?: string;
}

const STATUS_ICONS: Record<TStatusBadgeVariant, React.FunctionComponent<IMagIconProps>> = {
  success: StatusSuccessIcon,
  done: StatusSuccessIcon,
  warning: StatusWarningIcon,
  neutral: StatusNeutralIcon,
  danger: StatusDangerIcon
};

export function StatusBadge(props: IStatusBadgeProps): React.ReactElement {
  const variant: TStatusBadgeVariant = props.variant || 'neutral';
  const classNames: string = [styles.badge, styles[variant], props.className || ''].filter(Boolean).join(' ');
  const Icon: React.FunctionComponent<IMagIconProps> = STATUS_ICONS[variant];

  return (
    <span className={classNames}>
      <Icon className={styles.icon} />
      {props.label}
    </span>
  );
}

export function getStatusBadgeVariantFromOrderStatus(
  status: string,
  type: 'payment' | 'handover'
): TStatusBadgeVariant {
  if (type === 'payment') {
    return status === PAYMENT_STATUS.paid ? 'done' : 'warning';
  }

  if (status === HANDOVER_STATUS.done) {
    return 'done';
  }

  return status === HANDOVER_STATUS.waiting ? 'warning' : 'neutral';
}
