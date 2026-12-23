import * as React from 'react';
import { Modal } from '@fluentui/react';
import { CloseIcon } from '../MagIcons';
import { AppButton } from './AppButton';
import layerStyles from './fluentLayer.module.scss';
import styles from './ConfirmDialog.module.scss';

export interface IConfirmDialogAction {
  label: string;
  loadingLabel?: string;
  variant?: 'primary' | 'ghost' | 'secondary' | 'danger';
  onClick: () => void;
  disabled?: boolean;
}

export interface IConfirmDialogProps {
  isOpen: boolean;
  title: string;
  titleId?: string;
  isBlocking?: boolean;
  onDismiss: () => void;
  children?: React.ReactNode;
  primaryAction: IConfirmDialogAction;
  secondaryAction?: IConfirmDialogAction;
}

export function ConfirmDialog(props: IConfirmDialogProps): React.ReactElement {
  const titleId: string = props.titleId || 'mag-confirm-dialog-title';

  if (!props.isOpen) {
    return <></>;
  }

  return (
    <Modal
      isOpen
      isBlocking={!!props.isBlocking}
      isAlert={false}
      titleAriaId={titleId}
      className={styles.overlay}
      containerClassName={styles.card}
      scrollableContentClassName={styles.content}
      layerProps={{ styles: { root: layerStyles.layer } }}
      // Fluent vẫn gọi onDismiss khi bấm Esc dù đang khóa, nên phải tự chặn lúc đang xử lý
      onDismiss={props.isBlocking ? undefined : (): void => props.onDismiss()}
    >
      <div className={styles.header}>
        <h3 id={titleId} className={styles.title}>
          {props.title}
        </h3>
        <button
          type="button"
          className={styles.closeButton}
          onClick={props.onDismiss}
          disabled={!!props.isBlocking}
          aria-label="Đóng hộp thoại"
        >
          <CloseIcon size={14} />
        </button>
      </div>

      {props.children && <div className={styles.body}>{props.children}</div>}

      <div className={styles.footer}>
        {props.secondaryAction && (
          <AppButton
            variant={props.secondaryAction.variant || 'ghost'}
            disabled={!!props.secondaryAction.disabled || !!props.isBlocking}
            onClick={props.secondaryAction.onClick}
          >
            {props.secondaryAction.disabled && props.secondaryAction.loadingLabel
              ? props.secondaryAction.loadingLabel
              : props.secondaryAction.label}
          </AppButton>
        )}
        <AppButton
          variant={props.primaryAction.variant || 'primary'}
          disabled={!!props.primaryAction.disabled || !!props.isBlocking}
          onClick={props.primaryAction.onClick}
        >
          {props.primaryAction.disabled && props.primaryAction.loadingLabel
            ? props.primaryAction.loadingLabel
            : props.primaryAction.label}
        </AppButton>
      </div>
    </Modal>
  );
}
