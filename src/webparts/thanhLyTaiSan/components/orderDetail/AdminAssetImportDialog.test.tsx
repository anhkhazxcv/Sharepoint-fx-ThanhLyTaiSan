jest.mock('../services/assetImportService', () => ({
  loadProductCodeIdMap: jest.fn(),
  previewAssetImportFromExcel: jest.fn(),
  importAssetsFromExcel: jest.fn()
}));
jest.mock('../ToastProvider', () => ({
  useToast: () => ({ showToast: jest.fn() })
}));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import type { SPHttpClient } from '@microsoft/sp-http';
import { AdminAssetImportDialog } from './AdminAssetImportDialog';
import { importAssetsFromExcel, loadProductCodeIdMap, previewAssetImportFromExcel } from '../services/assetImportService';

/* eslint-disable @microsoft/spfx/pair-react-dom-render-unmount */

async function flush(): Promise<void> {
  for (let index: number = 0; index < 20; index += 1) {
    await Promise.resolve();
  }
}

describe('AdminAssetImportDialog', () => {
  let container: HTMLDivElement;
  let onClose: jest.Mock;
  let onCompleted: jest.Mock;

  function clickButton(label: string): void {
    const button: HTMLButtonElement = Array.prototype.slice
      .call(document.querySelectorAll('button'))
      .filter((element: HTMLButtonElement) => element.textContent === label)[0];

    button.click();
  }

  async function runImport(): Promise<void> {
    (loadProductCodeIdMap as jest.Mock).mockResolvedValue(new Map<string, number>());
    (previewAssetImportFromExcel as jest.Mock).mockResolvedValue({
      totalRows: 3,
      insertCount: 3,
      updateCount: 0,
      skippedEmptyRows: 0,
      operations: []
    });

    act(() => {
      ReactDOM.render(
        <AdminAssetImportDialog
          isOpen
          siteUrl="https://contoso.sharepoint.com"
          spHttpClient={{} as SPHttpClient}
          onClose={onClose}
          onCompleted={onCompleted}
        />,
        container
      );
    });

    const input: HTMLInputElement = document.querySelector('input[type="file"]') as HTMLInputElement;

    Object.defineProperty(input, 'files', {
      value: [{ name: 'a.xlsx', arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }]
    });

    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await flush();
    });
    await act(async () => {
      clickButton('Nhập dữ liệu');
      await flush();
    });
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    onClose = jest.fn();
    onCompleted = jest.fn();
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  });

  it('keeps the result visible after a partial failure and refreshes only on close', async () => {
    (importAssetsFromExcel as jest.Mock).mockResolvedValue({
      inserted: 1,
      updated: 0,
      failed: 2,
      errors: ['Thao tác 1 thất bại (HTTP 400).'],
      totalRows: 3
    });

    await runImport();

    expect(document.body.textContent).toContain('Kết quả nhập');
    expect(document.body.textContent).toContain('HTTP 400');
    expect(onCompleted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    act(() => clickButton('Đóng'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it('closes and refreshes immediately when every row succeeds', async () => {
    (importAssetsFromExcel as jest.Mock).mockResolvedValue({
      inserted: 3,
      updated: 0,
      failed: 0,
      errors: [],
      totalRows: 3
    });

    await runImport();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });
});
