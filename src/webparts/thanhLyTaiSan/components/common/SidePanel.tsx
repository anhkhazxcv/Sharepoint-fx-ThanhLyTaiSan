import * as React from 'react';
import { Panel, PanelType } from '@fluentui/react';
import { CloseIcon } from '../MagIcons';
import layerStyles from './fluentLayer.module.scss';
import styles from './SidePanel.module.scss';

export interface ISidePanelProps {
  title: string;
  titleId: string;
  subtitle?: string;
  onDismiss: () => void;
  children: React.ReactNode;
}

/** Panel chi tiết trượt từ bên phải (Fluent Panel): bấm ra ngoài hoặc Esc để đóng. */
export function SidePanel(props: ISidePanelProps): React.ReactElement {
  return (
    <Panel
      isOpen
      isLightDismiss
      hasCloseButton={false}
      type={PanelType.custom}
      customWidth="min(100%, 460px)"
      className={styles.panel}
      layerProps={{ styles: { root: layerStyles.layer } }}
      popupProps={{ ariaLabelledBy: props.titleId }}
      onDismiss={(): void => props.onDismiss()}
      onRenderHeader={(): React.ReactElement => (
        <div className={styles.header}>
          <div>
            <h3 id={props.titleId} className={styles.title}>
              {props.title}
            </h3>
            {props.subtitle && <span className={styles.subtitle}>{props.subtitle}</span>}
          </div>
          <button type="button" className={styles.closeButton} onClick={props.onDismiss} aria-label="Đóng chi tiết">
            <CloseIcon size={14} />
          </button>
        </div>
      )}
      onRenderBody={(): React.ReactElement => <div className={styles.body}>{props.children}</div>}
    />
  );
}
