jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));
jest.mock('./sharePointBatchUtils', () => ({ executeImportBatches: jest.fn() }));

import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteAuditLogs, getAuditLogs, writeAuditLog, type IAuditLogEntry } from './auditLogService';
import { executeImportBatches } from './sharePointBatchUtils';

const client: SPHttpClient = ({} as unknown) as SPHttpClient;
const entry: IAuditLogEntry = {
  operationId: 'op',
  action: 'Trừ tồn khi đặt hàng',
  result: 'Thành công',
  productCode: 'TS01',
  stockBefore: 5,
  quantityChange: -5,
  stockAfter: 0
};

async function write(entries: IAuditLogEntry[]): Promise<void> {
  writeAuditLog('https://x.test', client, entries);
  await new Promise((resolve: (value: unknown) => void) => setTimeout(resolve, 0));
}

describe('auditLogService.writeAuditLog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    (executeImportBatches as jest.Mock).mockResolvedValue({ failedCount: 0, errors: [], statusCodes: [201] });
  });

  it('ghi đủ cột vào list log, kể cả tồn kho bằng 0', async () => {
    await write([entry]);

    expect((executeImportBatches as jest.Mock).mock.calls[0][2]).toBe('lstLog');
    expect((executeImportBatches as jest.Mock).mock.calls[0][3][0].payload).toEqual({
      Title: 'Trừ tồn khi đặt hàng',
      Result: 'Thành công',
      OperationId: 'op',
      ProductCode: 'TS01',
      StockBefore: 5,
      QuantityChange: -5,
      StockAfter: 0
    });
  });

  it('không gửi gì khi không có dòng nào', async () => {
    await write([]);
    expect(executeImportBatches).not.toHaveBeenCalled();
  });

  it('lỗi ghi log không ném ra ngoài', async () => {
    (executeImportBatches as jest.Mock).mockRejectedValue(new Error('network'));
    await expect(write([entry])).resolves.toBeUndefined();
  });

  it('xóa log bằng Thùng rác và không ghi thêm dòng log nào', async () => {
    (executeImportBatches as jest.Mock).mockResolvedValueOnce({ successCount: 1, failedCount: 1 });

    expect(await deleteAuditLogs('https://x.test', client, [8, 9])).toEqual({ deleted: 1, failed: 1 });

    const calls: unknown[][] = (executeImportBatches as jest.Mock).mock.calls;
    expect(calls[0][3]).toMatchObject([{ type: 'recycle', itemId: 8 }, { type: 'recycle', itemId: 9 }]);
    expect(calls).toHaveLength(1);
  });

  it('ngừng ghi trong phiên khi list log chưa được tạo', async () => {
    (executeImportBatches as jest.Mock).mockResolvedValue({ failedCount: 1, errors: [], statusCodes: [404] });
    await write([entry]);
    await write([entry]);
    expect(executeImportBatches).toHaveBeenCalledTimes(1);
  });
});

describe('auditLogService.getAuditLogs', () => {
  const noFilter = { searchCode: '', onlyIssues: false, action: '' };

  function createClient(response: unknown): { client: SPHttpClient; get: jest.Mock } {
    const get = jest.fn().mockResolvedValue(response);
    return { client: ({ get } as unknown) as SPHttpClient, get };
  }

  it('đọc mới nhất trước và giữ nguyên tồn kho bằng 0', async () => {
    const { client: httpClient, get } = createClient({
      ok: true,
      status: 200,
      json: async () => ({
        value: [{ Id: 7, Title: 'Tạo đơn', Result: 'Thành công', StockAfter: 0, StockBefore: null, Author: { Title: 'An' } }],
        '@odata.nextLink': 'https://x.test/next'
      })
    });
    const page = await getAuditLogs('https://x.test/', httpClient, noFilter);

    expect(get.mock.calls[0][0]).toContain('$orderby=Id desc');
    expect(get.mock.calls[0][0]).not.toContain('$filter');
    expect(page.nextPageUrl).toBe('https://x.test/next');
    expect(page.records[0]).toMatchObject({ id: 7, userName: 'An', stockAfter: 0, stockBefore: undefined });
  });

  it('ghép bộ lọc và escape mã tìm kiếm', async () => {
    const { client: httpClient, get } = createClient({ ok: true, status: 200, json: async () => ({ value: [] }) });
    await getAuditLogs('https://x.test', httpClient, { searchCode: " O'1 ", onlyIssues: true, action: 'Tạo đơn' });

    expect(decodeURIComponent(get.mock.calls[0][0].split('$filter=')[1])).toBe(
      "(OrderId eq 'O''1' or ProductCode eq 'O''1' or OperationId eq 'O''1')" +
        " and (Result eq 'Thất bại' or Result eq 'Cần kiểm tra') and Title eq 'Tạo đơn'"
    );
  });

  it('báo rõ khi chưa tạo bảng log', async () => {
    const { client: httpClient } = createClient({ ok: false, status: 404 });
    await expect(getAuditLogs('https://x.test', httpClient, noFilter)).rejects.toThrow('Chưa có bảng log');
  });
});
