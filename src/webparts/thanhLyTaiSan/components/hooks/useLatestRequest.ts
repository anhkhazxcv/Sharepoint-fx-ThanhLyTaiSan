import * as React from 'react';

/** Gọi khi bắt đầu một lượt tải; hàm trả về cho biết lượt đó còn là lượt mới nhất và component còn hiển thị. */
export function useLatestRequest(): () => () => boolean {
  const requestIdRef = React.useRef<number>(0);

  React.useEffect(() => {
    return (): void => {
      requestIdRef.current += 1;
    };
  }, []);

  return React.useCallback((): (() => boolean) => {
    requestIdRef.current += 1;
    const requestId: number = requestIdRef.current;
    return (): boolean => requestId === requestIdRef.current;
  }, []);
}
