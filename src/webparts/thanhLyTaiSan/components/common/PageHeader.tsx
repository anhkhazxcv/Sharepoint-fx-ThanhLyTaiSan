import * as React from 'react';
import { PreviousIcon } from '../MagIcons';
import styles from './PageHeader.module.scss';

export interface IPageHeaderProps {
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** Trang chi tiết: link quay lại nằm trên tiêu đề. */
  onBack?: () => void;
  backLabel?: string;
}

export function PageHeader(props: IPageHeaderProps): React.ReactElement {
  return (
    <header className={styles.header}>
      <div className={styles.content}>
        {props.onBack && (
          <button type="button" className={styles.back} onClick={props.onBack}>
            <PreviousIcon size={10} />
            {props.backLabel || 'Quay lại'}
          </button>
        )}
        <h1 className={styles.title}>{props.title}</h1>
        {props.subtitle && <p className={styles.subtitle}>{props.subtitle}</p>}
      </div>
      {(props.meta || props.actions) && (
        <div className={styles.aside}>
          {props.meta && <div className={styles.meta}>{props.meta}</div>}
          {props.actions && <div className={styles.actions}>{props.actions}</div>}
        </div>
      )}
    </header>
  );
}
