jest.mock('./auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));

import type { SPHttpClient } from '@microsoft/sp-http';
import { editUnpaidOrder, type IEditUnpaidOrderResult } from './orderEditService';
import type { IOrderLineChange } from '../types';

const SITE_URL: string = 'https://contoso.sharepoint.com/sites/assets';

function json(value: unknown[]): unknown {
  return { ok: true, status: 200, json: async () => ({ value }), text: async () => '' };
}

function batch(statuses: number[]): unknown {
  return {
    ok: true,
    status: 200,
    text: async () => statuses.map((status: number) => 'HTTP/1.1 ' + String(status) + ' OK\r\n\r\n{}').join('\r\n')
  };
}

const header: Record<string, unknown> = {
  Id: 1,
  OrderId: '123456789012',
  Status: 'Chưa bàn giao',
  PaymentStatus: 'Chờ xác nhận',
  '@odata.etag': '"h1"'
};
const lineA: Record<string, unknown> = {
  Id: 11, ProductCode: 'TS01', LegalEntity: 'MAG', Quantity: 3, UnitPrice: 100, LineTotal: 300, '@odata.etag': '"a1"'
};
const lineB: Record<string, unknown> = {
  Id: 12, ProductCode: 'TS02', LegalEntity: 'MAG', Quantity: 1, UnitPrice: 50, LineTotal: 50, '@odata.etag': '"b1"'
};

function stock(stockA: number, stockB: number, tag: string): unknown {
  return json([
    { Id: 21, ProductCode: 'TS01', Stock: stockA, '@odata.etag': '"s' + tag + '"' },
    { Id: 22, ProductCode: 'TS02', Stock: stockB, '@odata.etag': '"t' + tag + '"' }
  ]);
}

// TS01: 3 → 1 (hoàn 2), TS02: bỏ (hoàn 1)
const changes: IOrderLineChange[] = [
  { productCode: 'TS01', currentQuantity: 3, nextQuantity: 1 },
  { productCode: 'TS02', currentQuantity: 1, nextQuantity: 0 }
];

describe('orderEditService.editUnpaidOrder', () => {
  let get: jest.Mock;
  let post: jest.Mock;

  function run(nextChanges: IOrderLineChange[] = changes): Promise<IEditUnpaidOrderResult> {
    return editUnpaidOrder({
      siteUrl: SITE_URL,
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      orderId: '123456789012',
      changes: nextChanges
    });
  }

  function body(index: number): string {
    return String(post.mock.calls[index][2].body);
  }

  beforeEach(() => {
    get = jest.fn().mockResolvedValueOnce(json([header])).mockResolvedValueOnce(json([lineA, lineB]));
    post = jest.fn();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('cập nhật đơn, chi tiết rồi hoàn tồn kho kèm ETag', async () => {
    get.mockResolvedValueOnce(stock(5, 0, '1'));
    post
      .mockResolvedValueOnce(batch([204]))
      .mockResolvedValueOnce(batch([204, 200]))
      .mockResolvedValueOnce(batch([204, 204]));

    const result: IEditUnpaidOrderResult = await run();

    expect(result).toMatchObject({ isEdited: true, message: '', totalAmount: 100, totalQuantity: 1, unresolvedStock: [] });
    expect(result.items).toEqual([
      { productCode: 'TS01', legalEntity: 'MAG', quantity: 1, unitPrice: 100, lineTotal: 100 }
    ]);
    expect(body(0)).toContain('lstDonHang');
    expect(body(0)).toContain('If-Match: "h1"');
    expect(body(0)).toContain('{"TotalQuantity":1,"TotalAmount":100}');
    expect(body(1)).toContain('If-Match: "a1"');
    expect(body(1)).toContain('{"Quantity":1,"LineTotal":100}');
    expect(body(1)).toContain('items(12)/recycle()');
    expect(body(2)).toContain('If-Match: "s1"');
    expect(body(2)).toContain('{"Stock":7}');
    expect(body(2)).toContain('{"Stock":1}');
  });

  it.each([
    ['đã thanh toán', { PaymentStatus: 'Đã thanh toán' }],
    ['đã sang bước bàn giao', { Status: 'Chờ bàn giao' }]
  ])('từ chối đơn %s mà không ghi gì', async (_label: string, override: Record<string, string>) => {
    get = jest
      .fn()
      .mockResolvedValueOnce(json([{ ...header, ...override }]))
      .mockResolvedValueOnce(json([lineA, lineB]));

    expect((await run()).isEdited).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ['tăng số lượng', 3, 4, 1],
    ['bỏ hết sản phẩm', 3, 0, 0],
    ['không đổi gì', 3, 3, 1],
    ['số lượng trong đơn đã khác', 2, 1, 1],
    ['số lượng lẻ', 3, 1.5, 1]
  ])('từ chối khi %s mà không ghi gì', async (_label: string, current: number, next: number, nextB: number) => {
    const result: IEditUnpaidOrderResult = await run([
      { productCode: 'TS01', currentQuantity: current, nextQuantity: next },
      { productCode: 'TS02', currentQuantity: 1, nextQuantity: nextB }
    ]);

    expect(result.isEdited).toBe(false);
    expect(result.message).not.toBe('');
    expect(post).not.toHaveBeenCalled();
  });

  it('dừng khi đơn vừa được người khác cập nhật (412)', async () => {
    post.mockResolvedValueOnce(batch([412]));

    expect((await run()).isEdited).toBe(false);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('mất kết nối khi ghi đầu đơn: khôi phục tổng tiền, không sửa chi tiết và tồn kho', async () => {
    get.mockResolvedValueOnce(json([lineA, lineB]));
    post
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ ok: true, status: 204, text: async () => '' });

    expect((await run()).isEdited).toBe(false);
    expect(post).toHaveBeenCalledTimes(2);
    expect(body(1)).toBe('{"TotalQuantity":4,"TotalAmount":350}');
  });

  it('cảnh báo kiểm tra tay, không hoàn tồn khi không đối chiếu lại được đơn', async () => {
    get.mockRejectedValueOnce(new Error('network'));
    post.mockResolvedValueOnce(batch([204])).mockRejectedValueOnce(new Error('network'));

    const result: IEditUnpaidOrderResult = await run();

    expect(result.isEdited).toBe(false);
    expect(result.message).toContain('tồn kho chưa được hoàn');
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('từ chối đơn có sản phẩm lặp dòng', async () => {
    get = jest
      .fn()
      .mockResolvedValueOnce(json([header]))
      .mockResolvedValueOnce(json([lineA, { ...lineA, Id: 13 }]));

    expect((await run()).isEdited).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it('đọc lại tồn kho và thử lại khi xung đột, không cộng trùng sản phẩm đã hoàn', async () => {
    get.mockResolvedValueOnce(stock(5, 0, '1')).mockResolvedValueOnce(stock(4, 1, '2'));
    post
      .mockResolvedValueOnce(batch([204]))
      .mockResolvedValueOnce(batch([204, 200]))
      .mockResolvedValueOnce(batch([412, 204]))
      .mockResolvedValueOnce(batch([204]));

    const result: IEditUnpaidOrderResult = await run();

    expect(result.unresolvedStock).toEqual([]);
    expect(body(3)).toContain('If-Match: "s2"');
    expect(body(3)).toContain('{"Stock":6}');
    expect(body(3)).not.toContain('items(22)');
  });

  it('báo rõ sản phẩm chưa hoàn được tồn kho và không thử lại', async () => {
    get.mockResolvedValueOnce(stock(5, 0, '1'));
    post
      .mockResolvedValueOnce(batch([204]))
      .mockResolvedValueOnce(batch([204, 200]))
      .mockResolvedValueOnce(batch([500, 204]));

    const result: IEditUnpaidOrderResult = await run();

    expect(result.isEdited).toBe(true);
    expect(result.unresolvedStock).toEqual([{ productCode: 'TS01', quantity: 2 }]);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('chỉ hoàn tồn kho cho dòng thực sự đã sửa và tính lại tổng tiền', async () => {
    get.mockResolvedValueOnce(json([lineA])).mockResolvedValueOnce(stock(5, 0, '1'));
    post
      .mockResolvedValueOnce(batch([204]))
      .mockResolvedValueOnce(batch([412, 200]))
      .mockResolvedValueOnce({ ok: true, status: 204, text: async () => '' })
      .mockResolvedValueOnce(batch([204]));

    const result: IEditUnpaidOrderResult = await run();

    expect(body(2)).toBe('{"TotalQuantity":3,"TotalAmount":300}');
    expect(result).toMatchObject({ isEdited: true, totalAmount: 300 });
    expect(result.message).not.toBe('');
    expect(result.restoredStock).toEqual([{ productCode: 'TS02', quantity: 1 }]);
    expect(body(3)).not.toContain('items(21)');
  });
});
