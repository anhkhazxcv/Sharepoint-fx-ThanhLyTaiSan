jest.mock('./auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('@microsoft/sp-http', () => ({
  SPHttpClient: {
    configurations: {
      v1: {}
    }
  }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import { writeAuditLog } from './auditLogService';
import {
  getStockReservationErrorMessage,
  isStockReservationError,
  reserveStockForOrder,
  StockReservationError,
  STOCK_CONFLICT_ERROR,
  STOCK_INSUFFICIENT_ERROR
} from './stockReservationService';

type TMockResponse = {
  ok: boolean;
  status?: number;
  json: jest.Mock<Promise<unknown>, []>;
  text: jest.Mock<Promise<string>, []>;
};

function createJsonResponse(value: unknown, status: number = 200): TMockResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(value),
    text: jest.fn().mockResolvedValue('')
  };
}

function createBatchResponse(statuses: number[]): TMockResponse {
  const body: string = statuses
    .map((status: number) => 'HTTP/1.1 ' + String(status) + ' OK\r\nContent-Type: application/json\r\n\r\n{}')
    .join('\r\n');

  return {
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue({}),
    text: jest.fn().mockResolvedValue(body)
  };
}

describe('orderTransactionService.reserveStockForOrder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Bỏ thời gian chờ giữa các lần thử lại.
    jest.spyOn(window, 'setTimeout').mockImplementation(((callback: () => void): number => {
      callback();
      return 0;
    }) as unknown as typeof window.setTimeout);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('deducts stock with etag before creating an order payload', async () => {
    const get = jest.fn().mockResolvedValueOnce(
      createJsonResponse({
        value: [
          {
            Id: 10,
            ProductCode: 'TS001',
            Stock: 5,
            '@odata.etag': '"1"'
          }
        ]
      })
    );
    const post = jest.fn().mockResolvedValueOnce(createBatchResponse([204]));
    const spHttpClient = ({
      get,
      post
    } as unknown) as SPHttpClient;

    const result = await reserveStockForOrder({
      siteUrl: 'https://contoso.sharepoint.com/sites/assets',
      spHttpClient,
      items: [{ productCode: 'TS001', quantity: 2, assetName: 'Tai san A' }]
    });

    expect(result.deductions).toEqual([
      {
        itemId: 10,
        productCode: 'TS001',
        previousStock: 5,
        deductedQuantity: 2
      }
    ]);
    expect(get.mock.calls[0][2].headers.Accept).toBe('application/json;odata.metadata=minimal');
    expect(post.mock.calls[0][0]).toContain('/_api/$batch');
    expect(post.mock.calls[0][2].body).toContain('If-Match: "1"');
    expect(post.mock.calls[0][2].body).toContain('"Stock":3');
  });

  function stockResponse(entries: Array<[number, string, number, string]>): TMockResponse {
    return createJsonResponse({
      value: entries.map(([id, code, stock, etag]: [number, string, number, string]) => ({
        Id: id,
        ProductCode: code,
        Stock: stock,
        '@odata.etag': '"' + etag + '"'
      }))
    });
  }

  function reserve(get: jest.Mock, post: jest.Mock): Promise<unknown> {
    return reserveStockForOrder({
      siteUrl: 'https://contoso.sharepoint.com/sites/assets',
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      items: [
        { productCode: 'TS001', quantity: 1, assetName: 'Tai san A' },
        { productCode: 'TS002', quantity: 1, assetName: 'Tai san B' }
      ]
    });
  }

  it('bị tranh chấp thì đọc lại và thử lại, không trừ lặp dòng đã xong', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(stockResponse([[10, 'TS001', 5, 'a1'], [11, 'TS002', 3, 'b1']]))
      .mockResolvedValueOnce(stockResponse([[11, 'TS002', 2, 'b2']]));
    const post = jest
      .fn()
      .mockResolvedValueOnce(createBatchResponse([204, 412]))
      .mockResolvedValueOnce(createBatchResponse([204]));

    await expect(reserve(get, post)).resolves.toMatchObject({
      deductions: [{ productCode: 'TS001', previousStock: 5 }, { productCode: 'TS002', previousStock: 2 }]
    });
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][2].body).toContain('If-Match: "b2"');
    expect(post.mock.calls[1][2].body).toContain('{"Stock":1}');
    expect(post.mock.calls[1][2].body).not.toContain('items(10)');
  });

  it('hết hàng giữa chừng thì cộng trả trên số mới nhất, không ghi đè lượt mua của người khác', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(stockResponse([[10, 'TS001', 5, 'a1'], [11, 'TS002', 1, 'b1']]))
      .mockResolvedValueOnce(stockResponse([[11, 'TS002', 0, 'b2']]))
      // Trong lúc đó người khác đã mua thêm 3 cái TS001: 4 → 1
      .mockResolvedValueOnce(stockResponse([[10, 'TS001', 1, 'a3']]));
    const post = jest
      .fn()
      .mockResolvedValueOnce(createBatchResponse([204, 412]))
      .mockResolvedValueOnce(createBatchResponse([204]));

    await expect(reserve(get, post)).rejects.toMatchObject({ code: 'INSUFFICIENT', productNames: ['Tai san B'] });
    expect(post.mock.calls[1][2].body).toContain('If-Match: "a3"');
    expect(post.mock.calls[1][2].body).toContain('{"Stock":2}');
  });

  it('tranh chấp mãi không được thì báo CONFLICT và không ghi log thừa', async () => {
    const get = jest.fn().mockResolvedValue(stockResponse([[10, 'TS001', 5, 'a1'], [11, 'TS002', 3, 'b1']]));
    const post = jest.fn().mockResolvedValue(createBatchResponse([412, 412]));

    await expect(reserve(get, post)).rejects.toMatchObject({ message: STOCK_CONFLICT_ERROR, code: 'CONFLICT' });

    const loggedRows: unknown[] = (writeAuditLog as jest.Mock).mock.calls.reduce(
      (rows: unknown[], call: unknown[]) => rows.concat(call[2]),
      []
    );
    expect(loggedRows).toEqual([]);
  });

  it('mất kết nối khi đang ghi thì không thử lại và ghi log để admin kiểm tra', async () => {
    const get = jest.fn().mockResolvedValue(stockResponse([[10, 'TS001', 5, 'a1'], [11, 'TS002', 3, 'b1']]));
    const post = jest.fn().mockRejectedValue(new Error('network'));

    await expect(reserve(get, post)).rejects.toThrow('network');
    expect(post).toHaveBeenCalledTimes(1);
    expect((writeAuditLog as jest.Mock).mock.calls[0][2]).toMatchObject([
      { productCode: 'TS001', result: 'Cần kiểm tra', stockBefore: 5, quantityChange: -1, stockAfter: 4 },
      { productCode: 'TS002', result: 'Cần kiểm tra' }
    ]);
  });

  it('throws insufficient stock when quantity exceeds current stock', async () => {
    const get = jest.fn().mockResolvedValueOnce(
      createJsonResponse({
        value: [{ Id: 10, ProductCode: 'TS001', Stock: 1, '@odata.etag': '"1"' }]
      })
    );
    const post = jest.fn();
    const spHttpClient = ({
      get,
      post
    } as unknown) as SPHttpClient;

    await expect(
      reserveStockForOrder({
        siteUrl: 'https://contoso.sharepoint.com/sites/assets',
        spHttpClient,
        items: [{ productCode: 'TS001', quantity: 2, assetName: 'Tai san A' }]
      })
    ).rejects.toMatchObject({
      code: 'INSUFFICIENT'
    });

    expect(post).not.toHaveBeenCalled();
  });
});

describe('orderTransactionService.isStockReservationError', () => {
  it('returns true for StockReservationError instance', () => {
    expect(isStockReservationError(new StockReservationError('CONFLICT'))).toBe(true);
  });

  it('returns true for plain object with conflict metadata', () => {
    expect(
      isStockReservationError({
        name: 'StockReservationError',
        code: 'CONFLICT',
        message: STOCK_CONFLICT_ERROR
      })
    ).toBe(true);
  });

  it('returns false for unrelated errors', () => {
    expect(isStockReservationError(new Error('other'))).toBe(false);
    expect(isStockReservationError(null)).toBe(false);
  });
});

describe('orderTransactionService.getStockReservationErrorMessage', () => {
  it('returns conflict message in Vietnamese', () => {
    expect(getStockReservationErrorMessage(new StockReservationError('CONFLICT'))).toBe(
      'Sản phẩm vừa được người khác đăng ký. Vui lòng kiểm tra lại giỏ hàng.'
    );
  });

  it('returns insufficient stock message with product names', () => {
    expect(getStockReservationErrorMessage(new StockReservationError('INSUFFICIENT', ['Tai san A']))).toBe(
      'Sản phẩm không còn đủ số lượng: Tai san A'
    );
  });

  it('returns generic insufficient stock message when product names are missing', () => {
    const error: StockReservationError = new StockReservationError('INSUFFICIENT');
    expect(error.message).toBe(STOCK_INSUFFICIENT_ERROR);
    expect(getStockReservationErrorMessage(error)).toBe('Sản phẩm không còn đủ số lượng.');
  });
});
