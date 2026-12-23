import * as React from 'react';
import styles from './StatCard.module.scss';

export interface IStatCardProps {
  label: string;
  value: React.ReactNode;
  meta?: React.ReactNode;
}

/** Số dài (thường là tiền) dùng cỡ chữ nhỏ hơn để không xuống dòng. */
const LONG_VALUE_LENGTH: number = 9;

export function StatCard(props: IStatCardProps): React.ReactElement {
  const isLong: boolean = typeof props.value === 'string' && props.value.length > LONG_VALUE_LENGTH;

  return (
    <article className={styles.card}>
      <span className={styles.label}>{props.label}</span>
      <strong className={`${styles.value} ${isLong ? styles.valueLong : ''}`}>{props.value}</strong>
      {props.meta && <span className={styles.meta}>{props.meta}</span>}
    </article>
  );
}

export function StatGrid(props: { children: React.ReactNode }): React.ReactElement {
  return <div className={styles.grid}>{props.children}</div>;
}
