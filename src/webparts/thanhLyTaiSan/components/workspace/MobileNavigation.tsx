import * as React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import logoMag from '../../assets/logoMAG.png';
import { CloseIcon, NavMoreIcon, type IMagIconProps } from '../MagIcons';
import styles from './MobileNavigation.module.scss';
import { ADMIN_NAV_ITEMS, BUYER_NAV_ITEMS, getNavCount, type INavCounts, type INavItem } from './navItems';
import { UserAvatar } from './UserAvatar';

export interface IMobileAppBarProps {
  userDisplayName: string;
  userEmail: string;
  userPhotoUrl?: string;
}

export function MobileAppBar(props: IMobileAppBarProps): React.ReactElement {
  const displayName: string = props.userDisplayName || 'Người dùng nội bộ';

  return (
    <header className={styles.appBar}>
      <img className={styles.logo} src={logoMag} alt="Logo MAG" />
      <strong className={styles.title}>Mua tài sản nội bộ</strong>
      <span title={displayName + ' — ' + props.userEmail}>
        <UserAvatar displayName={displayName} photoUrl={props.userPhotoUrl} />
      </span>
    </header>
  );
}

export interface IMobileBottomNavProps extends INavCounts {
  hasAdminRole: boolean;
}

/** Menu đáy trên mobile. Các mục quản trị nằm trong bảng chọn mở từ nút "Quản trị". */
export function MobileBottomNav(props: IMobileBottomNavProps): React.ReactElement {
  const { pathname } = useLocation();
  const [isAdminMenuOpen, setIsAdminMenuOpen] = React.useState<boolean>(false);
  const isAdminPage: boolean = ADMIN_NAV_ITEMS.some((item: INavItem) => pathname.indexOf(item.path) === 0);

  React.useEffect(() => {
    setIsAdminMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!isAdminMenuOpen) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsAdminMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return (): void => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdminMenuOpen]);

  function renderIcon(item: INavItem): React.ReactElement {
    const Icon: React.FunctionComponent<IMagIconProps> = item.icon;
    const count: number = getNavCount(item, props);

    return (
      <span className={styles.icon} aria-hidden="true">
        <Icon size={18} />
        {count > 0 && <span className={styles.badge}>{count > 99 ? '99+' : count}</span>}
      </span>
    );
  }

  function getAriaLabel(item: INavItem): string {
    return item.countKey ? item.label + ' (' + String(getNavCount(item, props)) + ')' : item.label;
  }

  return (
    <>
      {isAdminMenuOpen && (
        <div className={styles.overlay} onClick={(): void => setIsAdminMenuOpen(false)}>
          <nav
            id="mobile-admin-menu"
            className={styles.sheet}
            aria-label="Chức năng quản trị"
            onClick={(event: React.MouseEvent<HTMLElement>): void => event.stopPropagation()}
          >
            <div className={styles.sheetHeader}>
              <strong>Quản trị</strong>
              <button
                type="button"
                className={styles.closeButton}
                aria-label="Đóng menu quản trị"
                onClick={(): void => setIsAdminMenuOpen(false)}
              >
                <CloseIcon size={14} />
              </button>
            </div>
            {ADMIN_NAV_ITEMS.map((item: INavItem) => (
              <NavLink
                key={item.path}
                to={item.path}
                aria-label={getAriaLabel(item)}
                className={({ isActive }): string => styles.sheetItem + (isActive ? ' ' + styles.active : '')}
                onClick={(): void => setIsAdminMenuOpen(false)}
              >
                {renderIcon(item)}
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <nav className={styles.bottomNav} aria-label="Điều hướng chức năng">
        {BUYER_NAV_ITEMS.map((item: INavItem) => (
          <NavLink
            key={item.path}
            to={item.path}
            aria-label={getAriaLabel(item)}
            className={({ isActive }): string => styles.navItem + (isActive ? ' ' + styles.active : '')}
          >
            {renderIcon(item)}
            <span>{item.shortLabel}</span>
          </NavLink>
        ))}
        {props.hasAdminRole && (
          <button
            type="button"
            className={styles.navItem + (isAdminPage || isAdminMenuOpen ? ' ' + styles.active : '')}
            aria-expanded={isAdminMenuOpen}
            aria-controls="mobile-admin-menu"
            onClick={(): void => setIsAdminMenuOpen((isOpen: boolean) => !isOpen)}
          >
            <span className={styles.icon} aria-hidden="true">
              <NavMoreIcon size={18} />
            </span>
            <span>Quản trị</span>
          </button>
        )}
      </nav>
    </>
  );
}
