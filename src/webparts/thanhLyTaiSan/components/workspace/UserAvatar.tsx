import * as React from 'react';
import styles from '../OrderWorkspace.module.scss';

export interface IUserAvatarProps {
  displayName: string;
  photoUrl?: string;
}

export function UserAvatar(props: IUserAvatarProps): React.ReactElement {
  const [photoFailed, setPhotoFailed] = React.useState<boolean>(false);

  return (
    <div className={styles.userAvatar} aria-hidden="true">
      {props.photoUrl && !photoFailed ? (
        <img
          className={styles.userAvatarImg}
          src={props.photoUrl}
          alt=""
          onError={(): void => setPhotoFailed(true)}
        />
      ) : (
        props.displayName.charAt(0).toUpperCase()
      )}
    </div>
  );
}
