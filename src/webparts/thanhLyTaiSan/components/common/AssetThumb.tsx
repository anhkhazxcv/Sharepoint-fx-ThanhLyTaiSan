import * as React from 'react';
import { NoImageIcon } from '../MagIcons';
import styles from './AssetThumb.module.scss';

export interface IAssetThumbProps {
  src?: string;
  /** Để trống khi tên tài sản đã nằm ngay cạnh ảnh. */
  alt?: string;
  size?: 'sm' | 'md';
}

/** Ảnh tài sản cỡ nhỏ: thiếu ảnh hoặc ảnh lỗi thì hiện icon. */
export function AssetThumb(props: IAssetThumbProps): React.ReactElement {
  const [isBroken, setIsBroken] = React.useState<boolean>(false);

  React.useEffect(() => setIsBroken(false), [props.src]);

  return (
    <span className={`${styles.thumb} ${props.size === 'sm' ? styles.sizeSmall : ''}`}>
      {props.src && !isBroken ? (
        <img src={props.src} alt={props.alt || ''} loading="lazy" onError={(): void => setIsBroken(true)} />
      ) : (
        <NoImageIcon size={props.size === 'sm' ? 16 : 20} />
      )}
    </span>
  );
}
