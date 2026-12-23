import * as React from 'react';
import { SortAscendingIcon, SortDescendingIcon, SortNoneIcon } from '../MagIcons';
import styles from './DataTable.module.scss';

export type TDataTableSortDirection = 'asc' | 'desc';
export type TDataTableColumnAlign = 'left' | 'right' | 'center';

export interface IDataTableSortState {
  columnKey: string;
  direction: TDataTableSortDirection;
}

export interface IDataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: TDataTableColumnAlign;
  headerClassName?: string;
  cellClassName?: string;
  /** Độ rộng tối thiểu của cột, tính bằng px. */
  minWidth?: number;
  /** Chữ dài: hiện tối đa 2 dòng, rê chuột để xem đủ. */
  isLongText?: boolean;
  renderHeader?: () => React.ReactNode;
  render: (item: T) => React.ReactNode;
}

export interface IDataTableProps<T> {
  items: T[];
  columns: IDataTableColumn<T>[];
  getRowKey: (item: T) => string;
  sort?: IDataTableSortState;
  onSortChange?: (sort: IDataTableSortState) => void;
  ariaLabel?: string;
  tableClassName?: string;
  wrapClassName?: string;
  getRowClassName?: (item: T) => string | undefined;
}

function getAriaSortValue(
  columnKey: string,
  sort: IDataTableSortState | undefined
): 'none' | 'ascending' | 'descending' {
  if (!sort || sort.columnKey !== columnKey) {
    return 'none';
  }

  return sort.direction === 'asc' ? 'ascending' : 'descending';
}

function getSortIndicator(sort: IDataTableSortState | undefined, columnKey: string): React.ReactElement {
  if (!sort || sort.columnKey !== columnKey) {
    return <SortNoneIcon size={10} />;
  }

  return sort.direction === 'asc' ? <SortAscendingIcon size={10} /> : <SortDescendingIcon size={10} />;
}

function getAlignClassName(align: TDataTableColumnAlign | undefined): string | undefined {
  if (align === 'right') {
    return styles.alignRight;
  }

  if (align === 'center') {
    return styles.alignCenter;
  }

  return undefined;
}

function getColumnStyle(minWidth: number | undefined): React.CSSProperties | undefined {
  return minWidth ? { minWidth } : undefined;
}

function LongText(props: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className={styles.longText} title={typeof props.children === 'string' ? props.children : undefined}>
      {props.children}
    </div>
  );
}

export function DataTable<T>(props: IDataTableProps<T>): React.ReactElement {
  const handleHeaderClick = (column: IDataTableColumn<T>): void => {
    if (!column.sortable || !props.onSortChange) {
      return;
    }

    const currentSort: IDataTableSortState | undefined = props.sort;

    if (!currentSort || currentSort.columnKey !== column.key) {
      props.onSortChange({
        columnKey: column.key,
        direction: 'asc'
      });
      return;
    }

    props.onSortChange({
      columnKey: column.key,
      direction: currentSort.direction === 'asc' ? 'desc' : 'asc'
    });
  };

  return (
    <div className={`${styles.tableWrap} ${props.wrapClassName || ''}`.trim()}>
      <table
        className={`${styles.table} ${props.tableClassName || ''}`.trim()}
        aria-label={props.ariaLabel}
      >
        <thead>
          <tr>
            {props.columns.map((column: IDataTableColumn<T>) => {
              const alignClassName: string | undefined = getAlignClassName(column.align);
              const isActiveSort: boolean = !!props.sort && props.sort.columnKey === column.key;
              const headerClassName: string = [
                column.headerClassName,
                alignClassName,
                column.sortable && props.onSortChange ? styles.sortableTh : '',
                isActiveSort ? styles.sortActiveTh : ''
              ]
                .filter(Boolean)
                .join(' ');

              if (column.sortable && props.onSortChange) {
                return (
                  <th key={column.key} className={headerClassName} aria-sort={getAriaSortValue(column.key, props.sort)} style={getColumnStyle(column.minWidth)}>
                    <button
                      type="button"
                      className={styles.sortableHeader}
                      onClick={(): void => handleHeaderClick(column)}
                    >
                      <span className={styles.headerText}>{column.header}</span>
                      <span
                        className={`${styles.sortIndicator} ${isActiveSort ? styles.sortIndicatorActive : styles.sortIndicatorInactive}`}
                        aria-hidden="true"
                      >
                        {getSortIndicator(props.sort, column.key)}
                      </span>
                    </button>
                  </th>
                );
              }

              return (
                <th key={column.key} className={headerClassName} style={getColumnStyle(column.minWidth)}>
                  {column.renderHeader ? column.renderHeader() : column.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {props.items.map((item: T) => {
            const rowClassName: string | undefined = props.getRowClassName ? props.getRowClassName(item) : undefined;

            return (
              <tr key={props.getRowKey(item)} className={rowClassName}>
                {props.columns.map((column: IDataTableColumn<T>) => {
                  const cellClassName: string = [column.cellClassName, getAlignClassName(column.align)]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <td key={column.key} className={cellClassName || undefined} data-label={column.header}>
                      {column.isLongText ? <LongText>{column.render(item)}</LongText> : column.render(item)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
