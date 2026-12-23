import * as React from 'react';
import { FilterIcon } from '../MagIcons';
import { AppButton } from './AppButton';
import { SearchBox } from './SearchBox';
import styles from './FilterPanel.module.scss';

export interface IFilterPanelProps {
  searchValue: string;
  searchPlaceholder: string;
  searchLabel?: string;
  onSearchChange: (value: string) => void;
  /** Có thì chỉ tìm khi bấm nút hoặc Enter (mỗi lần tìm là một lần gọi máy chủ). */
  onSearchSubmit?: () => void;
  /** Số bộ lọc đang bật, không tính ô tìm kiếm. */
  activeCount: number;
  resultText?: string;
  onClear: () => void;
  /** Các ô lọc. Trên điện thoại được thu gọn sau nút "Bộ lọc". */
  children?: React.ReactNode;
}

export function FilterPanel(props: IFilterPanelProps): React.ReactElement {
  const [isExpanded, setIsExpanded] = React.useState<boolean>(false);
  const searchLabel: string = props.searchLabel || 'Tìm kiếm';
  const hasFilter: boolean = props.activeCount > 0 || !!props.searchValue.trim();

  return (
    <form
      className={styles.panel}
      role="search"
      onSubmit={(event: React.FormEvent<HTMLFormElement>): void => {
        event.preventDefault();

        if (props.onSearchSubmit) {
          props.onSearchSubmit();
        }
      }}
    >
      <div className={styles.grid}>
        <div className={styles.searchField}>
          <span className={styles.label} aria-hidden="true">
            {searchLabel}
          </span>
          <div className={styles.searchRow}>
            <SearchBox
              value={props.searchValue}
              placeholder={props.searchPlaceholder}
              ariaLabel={searchLabel}
              onChange={props.onSearchChange}
            />
            {props.onSearchSubmit && (
              <AppButton type="submit" variant="secondary" className={styles.searchButton}>
                Tìm
              </AppButton>
            )}
            {props.children && (
              <AppButton
                variant="secondary"
                className={styles.toggle}
                isExpanded={isExpanded}
                onClick={(): void => setIsExpanded(!isExpanded)}
              >
                <FilterIcon size={12} />
                {'Bộ lọc' + (props.activeCount ? ' (' + String(props.activeCount) + ')' : '')}
              </AppButton>
            )}
          </div>
        </div>

        <div className={`${styles.fields} ${isExpanded ? styles.fieldsExpanded : ''}`}>{props.children}</div>
      </div>

      {(props.resultText || hasFilter) && (
        <div className={styles.footer}>
          {props.resultText && (
            <span className={styles.result} role="status">
              {props.resultText}
            </span>
          )}
          {hasFilter && (
            <button type="button" className={styles.clear} onClick={props.onClear}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}
    </form>
  );
}
