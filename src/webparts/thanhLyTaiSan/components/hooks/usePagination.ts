import * as React from 'react';

export interface IPaginationProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions: number[];
  onPageSizeChange: (nextPageSize: number) => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
}

export interface IPaginationResult<T> {
  pageItems: T[];
  /** Truyền thẳng vào PaginationBar. */
  paginationProps: IPaginationProps;
}

/**
 * Chia trang trên danh sách đã lọc.
 * @param resetKeys đổi một giá trị bất kỳ (bộ lọc, sắp xếp) thì về trang 1; số phần tử phải cố định.
 * @param onPageChanged chạy khi người dùng đổi trang hoặc đổi số dòng, thường để cuộn về đầu danh sách.
 */
export function usePagination<T>(
  items: T[],
  pageSizeOptions: number[],
  resetKeys: unknown[],
  onPageChanged?: () => void
): IPaginationResult<T> {
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [pageSize, setPageSize] = React.useState<number>(pageSizeOptions[0]);
  const totalPages: number = Math.max(Math.ceil(items.length / pageSize), 1);

  const pageItems: T[] = React.useMemo((): T[] => {
    const startIndex: number = (currentPage - 1) * pageSize;
    return items.slice(startIndex, startIndex + pageSize);
  }, [currentPage, items, pageSize]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, resetKeys);

  React.useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  function goToPage(nextPage: number): void {
    if (nextPage < 1 || nextPage > totalPages) {
      return;
    }

    setCurrentPage(nextPage);
    if (onPageChanged) {
      onPageChanged();
    }
  }

  return {
    pageItems,
    paginationProps: {
      totalItems: items.length,
      currentPage,
      pageSize,
      pageSizeOptions,
      onPageSizeChange: (nextPageSize: number): void => {
        setPageSize(nextPageSize);
        setCurrentPage(1);
        if (onPageChanged) {
          onPageChanged();
        }
      },
      onPreviousPage: (): void => goToPage(currentPage - 1),
      onNextPage: (): void => goToPage(currentPage + 1)
    }
  };
}
