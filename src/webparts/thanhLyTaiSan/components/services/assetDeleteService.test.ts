jest.mock('./auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('@microsoft/sp-http', () => ({
  SPHttpClient: {
    configurations: {
      v1: {}
    }
  }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteAssetItems, loadAllAssetItemIds } from './assetDeleteService';

const SITE_URL: string = 'https://contoso.sharepoint.com/sites/demo';

function createIds(count: number): number[] {
  const ids: number[] = [];

  for (let id: number = 1; id <= count; id += 1) {
    ids.push(id);
  }

  return ids;
}

function createClient(getStatus: (itemId: number) => number): { client: SPHttpClient; post: jest.Mock } {
  const post: jest.Mock = jest.fn((_url: string, _config: unknown, options: { body: string }) => {
    const lines: string[] = options.body.match(/items\(\d+\)\/recycle\(\)/g) || [];
    const body: string = lines
      .map((line: string) => 'HTTP/1.1 ' + String(getStatus(Number(line.replace(/\D/g, '')))) + ' X\r\n\r\n{}')
      .join('\r\n');

    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  });

  return { client: { post } as unknown as SPHttpClient, post };
}

describe('assetDeleteService', () => {
  it('recycles every item through batches of at most 100 operations', async () => {
    const { client, post } = createClient(() => 200);
    const result = await deleteAssetItems({ siteUrl: SITE_URL, spHttpClient: client, itemIds: createIds(929) });

    expect(result).toEqual({ total: 929, deleted: 929, failed: 0, errors: [] });
    expect(post).toHaveBeenCalledTimes(10);

    const requestedIds: number[] = [];

    post.mock.calls.forEach((call: [string, unknown, { body: string }]) => {
      const body: string = call[2].body;
      const paths: string[] =
        body.match(/POST \S+\/lists\/getbytitle\('lstSanPham'\)\/items\(\d+\)\/recycle\(\) HTTP\/1\.1/g) || [];

      expect(call[0]).toBe(SITE_URL + '/_api/$batch');
      expect(body.indexOf('PATCH')).toBe(-1);
      expect(paths.length).toBeLessThanOrEqual(100);
      paths.forEach((path: string) => requestedIds.push(Number((path.match(/items\((\d+)\)/) as string[])[1])));
    });

    expect(requestedIds.sort((left: number, right: number) => left - right)).toEqual(createIds(929));
  });

  it('reports items SharePoint refused to delete', async () => {
    const { client } = createClient((itemId: number) => (itemId === 2 ? 403 : 200));
    const result = await deleteAssetItems({ siteUrl: SITE_URL, spHttpClient: client, itemIds: createIds(3) });

    expect(result.deleted).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.errors[0]).toContain('403');
  });

  it('sends nothing when the list is empty', async () => {
    const { client, post } = createClient(() => 200);
    const result = await deleteAssetItems({ siteUrl: SITE_URL, spHttpClient: client, itemIds: [] });

    expect(result.total).toBe(0);
    expect(post).not.toHaveBeenCalled();
  });

  it('loads ids across pages without relying on ProductCode', async () => {
    const get: jest.Mock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ value: [{ Id: 1 }, { Id: 2 }], '@odata.nextLink': 'https://next' })
      })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ value: [{ Id: 3 }] }) });

    expect(await loadAllAssetItemIds(SITE_URL, { get } as unknown as SPHttpClient)).toEqual([1, 2, 3]);
  });
});
