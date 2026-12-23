jest.mock('./auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('@microsoft/sp-http', () => ({
  SPHttpClient: {
    configurations: {
      v1: {}
    }
  }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteUnpaidTransactionOrder, removeIncompleteOrder } from './orderDeleteService';
import { getTransactionsByUser, updateOrderPaymentStatus } from './orderTransactionService';

type TMockResponse = {
  ok: boolean;
  json: jest.Mock<Promise<unknown>, []>;
  text: jest.Mock<Promise<string>, []>;
};

function createJsonResponse(value: unknown): TMockResponse {
  return {
    ok: true,
    json: jest.fn().mockResolvedValue(value),
    text: jest.fn().mockResolvedValue('')
  };
}

describe('orderTransactionService.getTransactionsByUser', () => {
  it('requests Created as a fallback field and maps detail rows', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(
        createJsonResponse({
          value: [
            {
              OrderId: 'ORD-001',
              EmployeeName: 'Nguyen Van A',
              EmployeeEmail: 'user@example.com',
              Created: '2026-03-30T10:00:00.000Z',
              TotalQuantity: 2,
              TotalAmount: 3000000,
              Status: 'Chưa bàn giao',
              PaymentStatus: 'Chờ xác nhận'
            }
          ]
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          value: [
            {
              OrderId: 'ORD-001',
              ProductCode: 'TS001',
              Quantity: 2,
              UnitPrice: 1500000,
              LineTotal: 3000000
            }
          ]
        })
      );
    const spHttpClient = ({
      get
    } as unknown) as SPHttpClient;

    const transactions = await getTransactionsByUser(
      'https://contoso.sharepoint.com/sites/assets',
      spHttpClient,
      'user@example.com'
    );

    expect(get.mock.calls[0][0]).toContain('$select=OrderId,EmployeeName,EmployeeEmail,OrderDate,Created,TotalQuantity,TotalAmount,Status,PaymentStatus,Id');
    expect(transactions).toHaveLength(1);
    expect(transactions[0].purchaseDate).toBe('2026-03-30T10:00:00.000Z');
    expect(transactions[0].items).toEqual([
      {
        productCode: 'TS001',
        legalEntity: '',
        quantity: 2,
        unitPrice: 1500000,
        lineTotal: 3000000
      }
    ]);
  });
});

describe('orderTransactionService.deleteUnpaidTransactionOrder', () => {
  it('hoàn tồn kho theo chi tiết đơn hiện có trên SharePoint', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ value: [{ OrderId: 'ORD-001', ProductCode: 'TS001', Quantity: 1 }] }))
      .mockResolvedValueOnce(createJsonResponse({ value: [{ Id: 30, OrderId: 'ORD-001' }] }))
      .mockResolvedValueOnce(createJsonResponse({ value: [{ Id: 20, OrderId: 'ORD-001' }] }))
      .mockResolvedValueOnce(
        createJsonResponse({ value: [{ Id: 10, ProductCode: 'TS001', Stock: 5, '@odata.etag': '"1"' }] })
      );
    const post = jest
      .fn()
      .mockResolvedValueOnce(createJsonResponse({}))
      .mockResolvedValueOnce(createJsonResponse({}))
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => 'HTTP/1.1 204 No Content' });

    const result = await deleteUnpaidTransactionOrder({
      siteUrl: 'https://contoso.sharepoint.com/sites/assets',
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      orderId: 'ORD-001'
    });

    expect(post.mock.calls[0][0]).toContain("'lstDonHang')/items(30)");
    expect(post.mock.calls[2][2].body).toContain('If-Match: "1"');
    expect(post.mock.calls[2][2].body).toContain('{"Stock":6}');
    expect(result).toEqual({ restoredStock: [{ productCode: 'TS001', quantity: 1 }], unresolvedStock: [] });
    expect(post).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['đơn đã bị admin khác xóa', []],
    ['đơn vừa được xác nhận thanh toán', [{ Id: 30, OrderId: 'ORD-001', PaymentStatus: 'Đã thanh toán' }]]
  ])('không hoàn tồn khi %s', async (_label: string, headers: unknown[]) => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ value: [{ OrderId: 'ORD-001', ProductCode: 'TS001', Quantity: 1 }] }))
      .mockResolvedValueOnce(createJsonResponse({ value: headers }));
    const post = jest.fn();

    await expect(
      deleteUnpaidTransactionOrder({
        siteUrl: 'https://contoso.sharepoint.com/sites/assets',
        spHttpClient: ({ get, post } as unknown) as SPHttpClient,
        orderId: 'ORD-001'
      })
    ).rejects.toThrow('Đơn hàng');
    expect(post).not.toHaveBeenCalled();
  });
});

describe('orderTransactionService.removeIncompleteOrder', () => {
  const batchOk: unknown = { ok: true, status: 200, text: async () => 'HTTP/1.1 200 OK' };

  function run(get: jest.Mock, post: jest.Mock): Promise<boolean> {
    return removeIncompleteOrder({
      siteUrl: 'https://contoso.sharepoint.com/sites/assets',
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      orderId: '123456789012'
    });
  }

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(window, 'setTimeout').mockImplementation(((callback: () => void): number => {
      callback();
      return 0;
    }) as unknown as typeof window.setTimeout);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('dọn đơn tạo dở vào Thùng rác và chỉ báo xong sau khi đọc lại không còn dòng nào', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce(createJsonResponse({ value: [{ Id: 30 }] }))
      .mockResolvedValue(createJsonResponse({ value: [] }));
    const post = jest.fn().mockResolvedValue(batchOk);

    expect(await run(get, post)).toBe(true);
    expect(get).toHaveBeenCalledTimes(4);
    expect(post.mock.calls[0][2].body).toContain("'lstDonHang')/items(30)/recycle()");
  });

  it('trả về false khi không đọc được, hoặc dòng vẫn còn vì không đủ quyền xóa', async () => {
    const post = jest.fn().mockResolvedValue(batchOk);

    expect(await run(jest.fn().mockRejectedValue(new Error('network')), post)).toBe(false);
    expect(await run(jest.fn().mockResolvedValue(createJsonResponse({ value: [{ Id: 30 }] })), post)).toBe(false);
  });
});

describe('orderTransactionService.updateOrderPaymentStatus with a bank reference', () => {
  function createClient(item: Record<string, unknown>): { client: SPHttpClient; post: jest.Mock } {
    const get = jest.fn().mockResolvedValue(createJsonResponse({ value: [item] }));
    const post = jest.fn().mockResolvedValue(createJsonResponse({}));
    return { client: ({ get, post } as unknown) as SPHttpClient, post };
  }

  const baseOptions = {
    siteUrl: 'https://contoso.sharepoint.com/sites/assets',
    orderId: '800000000001',
    paymentStatus: 'Đã thanh toán',
    paymentRef: 'FT1, FT2',
    expectedTotalAmount: 300000
  };

  it('writes the status and the reference in the same update', async () => {
    const { client, post } = createClient({ Id: 7, PaymentStatus: 'Chờ xác nhận', TotalAmount: 300000 });

    await updateOrderPaymentStatus({ ...baseOptions, spHttpClient: client });

    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual({ PaymentStatus: 'Đã thanh toán', PaymentRef: 'FT1, FT2' });
  });

  it('refuses when the order was confirmed after the statement was read', async () => {
    const { client, post } = createClient({ Id: 7, PaymentStatus: 'Đã thanh toán', TotalAmount: 300000 });

    await expect(updateOrderPaymentStatus({ ...baseOptions, spHttpClient: client })).rejects.toThrow('Đã thanh toán');
    expect(post).not.toHaveBeenCalled();
  });

  it('refuses when the order total changed after the statement was read', async () => {
    const { client, post } = createClient({ Id: 7, PaymentStatus: 'Chờ xác nhận', TotalAmount: 200000 });

    await expect(updateOrderPaymentStatus({ ...baseOptions, spHttpClient: client })).rejects.toThrow('Tổng tiền');
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps the old behaviour without a reference: no PaymentRef and no extra fields read', async () => {
    const get = jest.fn().mockResolvedValue(createJsonResponse({ value: [{ Id: 7 }] }));
    const post = jest.fn().mockResolvedValue(createJsonResponse({}));

    await updateOrderPaymentStatus({
      siteUrl: baseOptions.siteUrl,
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      orderId: '800000000001',
      paymentStatus: 'Đã thanh toán'
    });

    expect(get.mock.calls[0][0]).toContain('$select=Id&');
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual({ PaymentStatus: 'Đã thanh toán' });
  });
});

describe('orderTransactionService.updateOrderPaymentStatus retry', () => {
  it('lets a retry with the same bank reference through after a partial failure', async () => {
    const get = jest.fn().mockResolvedValue(
      createJsonResponse({ value: [{ Id: 7, PaymentStatus: 'Đã thanh toán', TotalAmount: 300000, PaymentRef: 'FT1' }] })
    );
    const post = jest.fn().mockResolvedValue(createJsonResponse({}));

    await updateOrderPaymentStatus({
      siteUrl: 'https://contoso.sharepoint.com/sites/assets',
      spHttpClient: ({ get, post } as unknown) as SPHttpClient,
      orderId: '800000000001',
      paymentStatus: 'Đã thanh toán',
      paymentRef: 'FT1',
      expectedTotalAmount: 300000
    });

    expect(post).toHaveBeenCalledTimes(1);
  });
});
