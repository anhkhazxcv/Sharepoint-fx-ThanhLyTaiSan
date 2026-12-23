import * as React from 'react';
import { NavLink } from 'react-router-dom';
import { CollapseIcon, ExpandIcon, type IMagIconProps } from '../MagIcons';
import logoMag from '../../assets/logoMAG.png';
import { ADMIN_NAV_ITEMS, BUYER_NAV_ITEMS, getNavCount, type INavCounts, type INavItem } from './navItems';
import { UserAvatar } from './UserAvatar';
import styles from '../OrderWorkspace.module.scss';

export interface IWorkspaceSidebarProps extends INavCounts {
  isSidebarCollapsed: boolean;
  /** Trên tablet menu luôn thu gọn nên không có nút mở rộng. */
  canToggleCollapse: boolean;
  hasAdminRole: boolean;
  userDisplayName: string;
  userEmail: string;
  userPhotoUrl?: string;
  onToggleCollapse: () => void;
}

interface IMenuCountBadgeProps {
  count: number;
  isSidebarCollapsed: boolean;
}

function MenuCountBadge(props: IMenuCountBadgeProps): React.ReactElement {
  if (!props.count) {
    return <></>;
  }

  if (props.isSidebarCollapsed) {
    return <span className={styles.menuBadge}>{props.count}</span>;
  }

  return <span className={styles.menuCount}>{props.count}</span>;
}

export function WorkspaceSidebar(props: IWorkspaceSidebarProps): React.ReactElement {
  function menuButtonClassName(isActive: boolean): string {
    return (
      styles.menuButton +
      ' ' +
      (isActive ? styles.menuButtonActive : '') +
      ' ' +
      (props.isSidebarCollapsed ? styles.menuButtonCollapsed : '')
    );
  }

  const displayName: string = props.userDisplayName || 'Người dùng nội bộ';

  function renderNavItem(item: INavItem): React.ReactElement {
    const Icon: React.FunctionComponent<IMagIconProps> = item.icon;
    const count: number = getNavCount(item, props);
    const title: string = item.countKey ? item.label + ' (' + String(count) + ')' : item.label;
    const badge: React.ReactElement = <MenuCountBadge count={count} isSidebarCollapsed={props.isSidebarCollapsed} />;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        className={({ isActive }): string => menuButtonClassName(isActive)}
        aria-label={title}
        title={title}
      >
        <span className={styles.menuIcon} aria-hidden="true">
          <Icon className={styles.menuIconSvg} />
          {props.isSidebarCollapsed && badge}
        </span>
        {!props.isSidebarCollapsed && (
          <span className={styles.menuText}>
            <span className={styles.menuLabel}>{item.label}</span>
            {badge}
          </span>
        )}
      </NavLink>
    );
  }

  return (
    <aside className={styles.sidebar + ' ' + (props.isSidebarCollapsed ? styles.sidebarCollapsed : '')}>
      <div className={styles.sidebarInner}>
        <div className={styles.sidebarHeader}>
          <div className={styles.brandBlock}>
            <img className={styles.brandLogo} src={logoMag} alt="Logo MAG" />
            {!props.isSidebarCollapsed && (
              <div className={styles.brandText}>
                <strong className={styles.brandTitle}>Mua tài sản nội bộ</strong>
                <span className={styles.brandSubtitle}>Masterise Group</span>
              </div>
            )}
          </div>
        </div>

        <nav className={styles.menuList} aria-label="Điều hướng chức năng">
          {!props.isSidebarCollapsed && <div className={styles.menuSectionLabel}>Giao dịch</div>}
          {BUYER_NAV_ITEMS.map(renderNavItem)}

          {props.hasAdminRole && (
            <>
              <hr className={styles.menuSectionDivider} />
              {!props.isSidebarCollapsed && <div className={styles.menuSectionLabel}>Quản trị</div>}
              {ADMIN_NAV_ITEMS.map(renderNavItem)}
            </>
          )}
        </nav>

        <div className={styles.sidebarFooter}>
          <div
            className={styles.userChip + ' ' + (props.isSidebarCollapsed ? styles.userChipCollapsed : '')}
            title={displayName + ' — ' + props.userEmail}
          >
            <UserAvatar displayName={displayName} photoUrl={props.userPhotoUrl} />
            {!props.isSidebarCollapsed && (
              <div className={styles.userMeta}>
                <div className={styles.userMetaName}>{displayName}</div>
                <div className={styles.userMetaEmail}>{props.userEmail}</div>
              </div>
            )}
          </div>

          {props.canToggleCollapse && (
            <div className={styles.collapseButtonRow}>
              <button
                type="button"
                className={styles.collapseButton}
                onClick={props.onToggleCollapse}
                aria-label={props.isSidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
                title={props.isSidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
              >
                {props.isSidebarCollapsed ? <ExpandIcon size={14} /> : <CollapseIcon size={14} />}
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
