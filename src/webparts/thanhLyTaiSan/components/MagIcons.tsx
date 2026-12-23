import * as React from 'react';
import {
  FaArrowDown,
  FaArrowUp,
  FaBars,
  FaBox,
  FaBoxOpen,
  FaCalendarAlt,
  FaCheck,
  FaCheckCircle,
  FaCheckSquare,
  FaChevronDown,
  FaChevronLeft,
  FaChevronRight,
  FaClipboardList,
  FaClock,
  FaCog,
  FaCopy,
  FaExchangeAlt,
  FaExclamationTriangle,
  FaFilter,
  FaHistory,
  FaImage,
  FaListUl,
  FaLock,
  FaMinusCircle,
  FaSearch,
  FaShoppingCart,
  FaSort,
  FaStore,
  FaTag,
  FaTimes,
  FaTimesCircle,
  FaTrashAlt
} from 'react-icons/fa';

export interface IMagIconProps {
  className?: string;
  size?: number;
}

// Nơi duy nhất import react-icons. Tên theo ý nghĩa, không theo tên hình (DESIGN_UI §6).
function createIcon(source: unknown): React.FunctionComponent<IMagIconProps> {
  const Source = source as React.ComponentType<React.ComponentProps<'svg'> & { size?: number }>;

  return function MagIcon(props: IMagIconProps): React.ReactElement {
    return <Source className={props.className} size={props.size} aria-hidden={true} />;
  };
}

export const NavRegisterIcon = createIcon(FaStore);
export const NavCartIcon = createIcon(FaShoppingCart);
export const NavOrdersIcon = createIcon(FaListUl);
export const NavAssetsIcon = createIcon(FaBox);
export const NavTransactionsIcon = createIcon(FaExchangeAlt);
export const NavReconciliationIcon = createIcon(FaCheckSquare);
export const NavPurchasedIcon = createIcon(FaBoxOpen);
export const NavAuditLogIcon = createIcon(FaHistory);
export const NavSettingsIcon = createIcon(FaCog);
export const NavMoreIcon = createIcon(FaBars);
export const CollapseIcon = createIcon(FaChevronLeft);
export const ExpandIcon = createIcon(FaChevronRight);

export const CalendarIcon = createIcon(FaCalendarAlt);
export const CheckIcon = createIcon(FaCheck);
export const DropdownIcon = createIcon(FaChevronDown);
export const PreviousIcon = createIcon(FaChevronLeft);
export const NextIcon = createIcon(FaChevronRight);
export const CloseIcon = createIcon(FaTimes);
export const CopyIcon = createIcon(FaCopy);
export const DeleteIcon = createIcon(FaTrashAlt);
export const SearchIcon = createIcon(FaSearch);
export const FilterIcon = createIcon(FaFilter);
export const SortNoneIcon = createIcon(FaSort);
export const SortAscendingIcon = createIcon(FaArrowUp);
export const SortDescendingIcon = createIcon(FaArrowDown);

export const StatusSuccessIcon = createIcon(FaCheckCircle);
export const StatusWarningIcon = createIcon(FaClock);
export const StatusNeutralIcon = createIcon(FaMinusCircle);
export const StatusDangerIcon = createIcon(FaTimesCircle);

export const StepDoneIcon = createIcon(FaCheck);
export const WaitingIcon = createIcon(FaClock);
export const WarningIcon = createIcon(FaExclamationTriangle);
export const LockedIcon = createIcon(FaLock);
export const EmptyOrderIcon = createIcon(FaClipboardList);
export const NoImageIcon = createIcon(FaImage);
export const DiscountIcon = createIcon(FaTag);
