const mockShowToast = jest.fn();

jest.mock('../ToastProvider', () => ({ useToast: () => ({ showToast: mockShowToast }) }));
jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));
jest.mock('../services/auditLogService', () => ({ AUDIT_ACTIONS: ['Tạo đơn'], getAuditLogs: jest.fn(), deleteAuditLogs: jest.fn() }));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AdminAuditLogPage } from './AdminAuditLogPage';
import { deleteAuditLogs, getAuditLogs } from '../services/auditLogService';
import type { IAuditLogRecord } from '../types';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

const record: IAuditLogRecord = {
  id: 1,
  created: '2026-12-11T05:00:00Z',
  userName: 'Nguyễn Văn A',
  action: 'Trừ tồn khi đặt hàng',
  result: 'Cần kiểm tra',
  operationId: 'op-1',
  orderId: '',
  productCode: 'TS01',
  stockBefore: 1,
  quantityChange: -1,
  stockAfter: 0,
  detail: ''
};
const client: SPHttpClient = ({} as unknown) as SPHttpClient;

describe('AdminAuditLogPage', () => {
  let container: HTMLDivElement;
  const load = getAuditLogs as jest.Mock;

  async function render(): Promise<void> {
    await act(async () => {
      ReactDOM.render(<AdminAuditLogPage siteUrl="https://x.test" spHttpClient={client} />, container);
    });
  }

  async function click(label: string): Promise<void> {
    const button: HTMLButtonElement = Array.prototype.slice
      .call(container.querySelectorAll('button'))
      .filter((item: HTMLButtonElement) => item.textContent === label)[0];
    await act(async () => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('hiện dòng log, kể cả tồn sau bằng 0', async () => {
    load.mockResolvedValue({ records: [record] });
    await render();

    const cells: string[] = Array.prototype.slice
      .call(container.querySelectorAll('tbody td'))
      .map((cell: HTMLElement) => cell.textContent);
    expect(cells.slice(2)).toEqual(['Nguyễn Văn A', 'Trừ tồn khi đặt hàng', 'Cần kiểm tra', '-', 'TS01', '1', '-1', '0', '-', 'op-1']);
  });

  it('bấm vào mã thì lọc theo mã đó', async () => {
    load.mockResolvedValue({ records: [record] });
    await render();
    await click('op-1');

    expect(load.mock.calls[1][2]).toEqual({ searchCode: 'op-1', onlyIssues: false, action: '' });
  });

  it('tải thêm thì nối tiếp vào danh sách', async () => {
    load
      .mockResolvedValueOnce({ records: [record], nextPageUrl: 'https://x.test/next' })
      .mockResolvedValueOnce({ records: [{ ...record, id: 2 }] });
    await render();
    await click('Tải thêm');

    expect(load.mock.calls[1][3]).toBe('https://x.test/next');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(container.textContent).not.toContain('Tải thêm');
  });

  it('chỉ xóa các dòng đã chọn sau khi xác nhận, rồi tải lại', async () => {
    load.mockResolvedValue({ records: [record, { ...record, id: 2 }] });
    (deleteAuditLogs as jest.Mock).mockResolvedValue({ deleted: 1, failed: 0 });
    await render();

    await act(async () => {
      (container.querySelector('[aria-label="Chọn dòng log 2"]') as HTMLInputElement).click();
    });
    await click('Xóa 1 dòng');
    expect(deleteAuditLogs).not.toHaveBeenCalled();

    await click('Hủy');
    expect(deleteAuditLogs).not.toHaveBeenCalled();

    await click('Xóa 1 dòng');
    await click('Xóa');
    expect((deleteAuditLogs as jest.Mock).mock.calls).toEqual([['https://x.test', client, [2]]]);
    expect(mockShowToast).toHaveBeenCalledWith('Đã xóa 1 dòng log.', 'success');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('hiện lỗi và cho thử lại', async () => {
    load.mockRejectedValueOnce(new Error('Chưa có bảng log')).mockResolvedValueOnce({ records: [] });
    await render();
    expect(container.textContent).toContain('Chưa có bảng log');

    await click('Thử lại');
    expect(container.textContent).toContain('Chưa có nhật ký nào');
  });
});
