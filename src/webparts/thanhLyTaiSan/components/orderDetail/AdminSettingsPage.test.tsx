const mockShowToast = jest.fn();

jest.mock('../ToastProvider', () => ({ useToast: () => ({ showToast: mockShowToast }) }));
jest.mock('@microsoft/sp-http', () => ({ SPHttpClient: { configurations: { v1: {} } } }));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, Simulate } from 'react-dom/test-utils';
import type { SPHttpClient } from '@microsoft/sp-http';
import * as bankAccountService from '../services/bankAccountService';
import * as configService from '../services/configService';
import { createConflictError } from '../services/sharePointListUtils';
import type { IAssetItem } from '../types';
import { AdminSettingsPage } from './AdminSettingsPage';

import type { IBankAccount } from '../types';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

const configRecords: configService.IConfigRecord[] = [
  { id: 1, etag: '"1"', title: 'StartOrder', label: '', value: 'true' },
  { id: 2, etag: '"2"', title: 'MaxOrder', label: '', value: '10' },
  { id: 3, etag: '"3"', title: 'BlackListUser', label: '', value: 'a@x.com' }
];
const account: IBankAccount = { id: 5, etag: '"5"', legalEntity: 'MAG', accountNumber: '0111222333' };

describe('AdminSettingsPage', () => {
  let container: HTMLDivElement;
  let save: jest.SpyInstance;
  let saveAccount: jest.SpyInstance;
  let unpaidCount: jest.SpyInstance;
  const onSessionChanged = jest.fn();
  const onConfigChanged = jest.fn();
  const onBankAccountsChanged = jest.fn();

  function button(label: string): HTMLButtonElement {
    const matches: HTMLButtonElement[] = Array.prototype.slice
      .call(document.querySelectorAll('button'))
      .filter((item: HTMLButtonElement) => item.textContent === label);
    if (!matches.length) {
      throw new Error('Không thấy nút ' + label);
    }
    return matches[matches.length - 1];
  }

  async function click(label: string): Promise<void> {
    await act(async () => {
      Simulate.click(button(label));
    });
  }

  function type(input: Element, value: string): void {
    act(() => {
      (input as HTMLInputElement).value = value;
      Simulate.change(input);
    });
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(configService, 'loadConfigRecords').mockResolvedValue(configRecords);
    save = jest.spyOn(configService, 'saveConfigValue').mockResolvedValue(undefined);
    jest.spyOn(bankAccountService, 'loadBankAccounts').mockResolvedValue([account]);
    saveAccount = jest.spyOn(bankAccountService, 'saveBankAccount').mockResolvedValue(undefined);
    unpaidCount = jest.spyOn(bankAccountService, 'getUnpaidOrderCount').mockResolvedValue(2);
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      ReactDOM.render(
        <AdminSettingsPage
          siteUrl="https://contoso.sharepoint.com"
          spHttpClient={({} as unknown) as SPHttpClient}
          assets={[({ assetCode: 'TS01', legalEntity: 'MGR' } as unknown) as IAssetItem]}
          legalEntities={['MAG', 'MGR']}
          onConfigChanged={onConfigChanged}
          onSessionChanged={onSessionChanged}
          onBankAccountsChanged={onBankAccountsChanged}
        />,
        container
      );
    });
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
    jest.restoreAllMocks();
  });

  it('đóng phiên phải xác nhận trước khi ghi', async () => {
    await click('Đóng phiên');
    expect(save).not.toHaveBeenCalled();

    await click('Xác nhận');
    expect(save.mock.calls[0].slice(2)).toEqual(['StartOrder', 'false', configRecords[0]]);
    expect(onSessionChanged).toHaveBeenCalledWith(false);
  });

  it('chỉ lưu hạn mức đã đổi và không nhận giá trị sai', async () => {
    const input: Element = document.querySelectorAll('input')[0];
    type(input, '0');
    expect(button('Lưu hạn mức').disabled).toBe(true);

    type(input, '7');
    await click('Lưu hạn mức');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0].slice(2)).toEqual(['MaxOrder', '7', configRecords[1]]);
    expect(onConfigChanged).toHaveBeenCalled();
  });

  it('thêm email vào danh sách chặn, xung đột thì bỏ bản nháp', async () => {
    type(document.querySelector('input[aria-label="Email cần chặn"]') as Element, 'B@x.com');
    await click('Thêm');
    save.mockRejectedValue(createConflictError());
    await click('Lưu danh sách chặn');

    expect(save.mock.calls[0].slice(2)).toEqual(['BlackListUser', 'a@x.com;b@x.com', configRecords[2]]);
    expect(mockShowToast.mock.calls[0][0]).toContain('người khác thay đổi');
    expect(document.body.textContent).toContain('Danh sách chặn (1)');
  });

  it('đổi số tài khoản: cảnh báo số đơn bị ảnh hưởng rồi mới lưu', async () => {
    expect(document.body.textContent).toContain('Chưa có tài khoản cho: MGR');
    await click('Sửa');
    type(document.querySelector('[role="dialog"] input') as Element, '0444 555 666');
    await click('Tiếp tục');

    expect(document.body.textContent).toContain('2 đơn chưa thanh toán');
    expect(saveAccount).not.toHaveBeenCalled();
    await click('Xác nhận lưu');
    expect(saveAccount.mock.calls[0].slice(1)).toEqual([account, 'MAG', '0444555666']);
    expect(onBankAccountsChanged).toHaveBeenCalled();
  });

  it('không cho xóa khi còn đơn chưa thanh toán hoặc không kiểm tra được đơn', async () => {
    const remove = jest.spyOn(bankAccountService, 'deleteBankAccount').mockResolvedValue(undefined);
    await click('Xóa');
    await click('Tiếp tục');
    expect(document.body.textContent).toContain('không thể xóa');

    unpaidCount.mockRejectedValue(new Error('403'));
    await click('Tiếp tục');
    expect(document.body.textContent).toContain('Không kiểm tra được đơn');
    expect(remove).not.toHaveBeenCalled();

    unpaidCount.mockResolvedValue(0);
    await click('Tiếp tục');
    await click('Xác nhận xóa');
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
