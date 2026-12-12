import * as React from 'react';
import { FiCopy } from 'react-icons/fi';
import { useToast } from '../ToastProvider';
import { copyText } from '../utils/clipboard';
import styles from './CopyButton.module.scss';

export interface ICopyButtonProps {
  value: string;
  /** Tên nội dung được sao chép, ví dụ "số tài khoản". */
  label: string;
}

export function CopyButton(props: ICopyButtonProps): React.ReactElement {
  const { showToast } = useToast();

  function handleClick(): void {
    copyText(props.value).then(
      (isCopied: boolean): void => {
        showToast(
          isCopied ? 'Đã sao chép ' + props.label + '.' : 'Không sao chép được. Vui lòng chọn và sao chép thủ công.',
          isCopied ? 'success' : 'error'
        );
      },
      (): void => undefined
    );
  }

  return (
    <button
      type="button"
      className={styles.copyButton}
      onClick={handleClick}
      aria-label={'Sao chép ' + props.label}
      title={'Sao chép ' + props.label}
    >
      <FiCopy size={14} aria-hidden="true" />
    </button>
  );
}
