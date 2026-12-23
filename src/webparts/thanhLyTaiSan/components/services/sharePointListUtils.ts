import { SPHttpClient, SPHttpClientResponse } from '@microsoft/sp-http';

const MAX_THROTTLE_RETRIES: number = 3;

export type TSharePointItem = Record<string, unknown>;

const HTTP_PRECONDITION_FAILED: number = 412;
const CONFLICT_ERROR_NAME: string = 'SharePointConflictError';

/** Dòng dữ liệu đã bị người khác sửa kể từ lúc đọc (ETag không còn khớp). */
export function createConflictError(): Error {
  const error: Error = new Error('Dữ liệu vừa được người khác thay đổi.');
  error.name = CONFLICT_ERROR_NAME;
  return error;
}

export function isConflictError(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as Error).name === CONFLICT_ERROR_NAME;
}

/** Chỉ có khi đọc bằng getListItems với includeEtag. */
export function getODataEtag(item: TSharePointItem): string | undefined {
  const etag: unknown = item['@odata.etag'];
  return typeof etag === 'string' && etag.trim() !== '' ? etag : undefined;
}

export function getStringValue(item: TSharePointItem, candidates: string[], fallback: string = ''): string {
  for (let index: number = 0; index < candidates.length; index += 1) {
    const candidate: string = candidates[index];
    const value: unknown = item[candidate];

    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
  }

  return fallback;
}

export function getNumberValue(item: TSharePointItem, candidates: string[], fallback: number = 0): number {
  for (let index: number = 0; index < candidates.length; index += 1) {
    const candidate: string = candidates[index];
    const value: unknown = item[candidate];

    if (typeof value === 'number') {
      return value;
    }

    if (typeof value === 'string' && value.trim() !== '') {
      const parsedValue: number = Number(value);

      if (!isNaN(parsedValue)) {
        return parsedValue;
      }
    }
  }

  return fallback;
}

export function getBooleanValue(item: TSharePointItem, candidates: string[], fallback: boolean = false): boolean {
  for (let index: number = 0; index < candidates.length; index += 1) {
    const candidate: string = candidates[index];
    const value: unknown = item[candidate];

    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      return value !== 0;
    }

    if (typeof value === 'string' && value.trim() !== '') {
      const normalizedValue: string = value.trim().toLowerCase();

      if (normalizedValue === 'true' || normalizedValue === '1' || normalizedValue === 'yes') {
        return true;
      }

      if (normalizedValue === 'false' || normalizedValue === '0' || normalizedValue === 'no') {
        return false;
      }
    }
  }

  return fallback;
}

export function escapeODataValue(value: string): string {
  return value.replace(/'/g, "''");
}

export function buildOrFilter(fieldName: string, values: string[]): string {
  return values
    .map((value: string) => fieldName + " eq '" + escapeODataValue(value) + "'")
    .join(' or ');
}

async function sendWithRetry(
  send: () => Promise<SPHttpClientResponse>,
  retryStatuses: number[]
): Promise<SPHttpClientResponse> {
  let response: SPHttpClientResponse = await send();

  for (
    let attempt: number = 0;
    attempt < MAX_THROTTLE_RETRIES && retryStatuses.indexOf(response.status) >= 0;
    attempt += 1
  ) {
    const retryAfterSeconds: number = Number(response.headers.get('Retry-After')) || 3;
    await new Promise<void>((resolve: () => void) => {
      window.setTimeout(resolve, Math.min(retryAfterSeconds, 30) * 1000);
    });
    response = await send();
  }

  return response;
}

/** Đọc dữ liệu, tự thử lại khi SharePoint quá tải (429) hoặc tạm ngưng (503). */
export function getWithRetry(spHttpClient: SPHttpClient, requestUrl: string, accept: string): Promise<SPHttpClientResponse> {
  return sendWithRetry(
    () => spHttpClient.get(requestUrl, SPHttpClient.configurations.v1, { headers: { Accept: accept } }),
    [429, 503]
  );
}

export async function postListItem(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  listTitle: string,
  payload: Record<string, unknown>
): Promise<void> {
  const requestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items";
  const send = (): Promise<SPHttpClientResponse> => spHttpClient.post(
    requestUrl,
    SPHttpClient.configurations.v1,
    {
      headers: {
        Accept: 'application/json;odata.metadata=none',
        'Content-Type': 'application/json;odata.metadata=none'
      },
      body: JSON.stringify(payload)
    }
  );
  // 429: SharePoint từ chối vì quá tải, chắc chắn chưa ghi nên gửi lại an toàn.
  const response: SPHttpClientResponse = await sendWithRetry(send, [429]);

  if (!response.ok) {
    const errorText: string = await response.text();
    throw new Error('Không thể ghi dữ liệu vào SharePoint list ' + listTitle + '. Response: ' + errorText);
  }
}

export async function getListItemByFilter(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  listTitle: string,
  filterQuery: string,
  selectFields: string[] = ['Id']
): Promise<TSharePointItem | undefined> {
  const requestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items?$top=1&$select=" +
    selectFields.join(',') +
    '&$filter=' +
    encodeURIComponent(filterQuery);
  const response: SPHttpClientResponse = await getWithRetry(
    spHttpClient,
    requestUrl,
    'application/json;odata.metadata=none'
  );

  if (!response.ok) {
    const errorText: string = await response.text();
    throw new Error('Không thể đọc dữ liệu từ SharePoint list ' + listTitle + '. Response: ' + errorText);
  }

  const json: { value?: TSharePointItem[] } = (await response.json()) as { value?: TSharePointItem[] };

  if (!json.value || !json.value.length) {
    return undefined;
  }

  return json.value[0];
}

export async function updateListItemById(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  listTitle: string,
  itemId: number,
  payload: Record<string, unknown>,
  etag: string = '*'
): Promise<void> {
  const requestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items(" +
    String(itemId) +
    ')';
  const response: SPHttpClientResponse = await spHttpClient.post(
    requestUrl,
    SPHttpClient.configurations.v1,
    {
      headers: {
        Accept: 'application/json;odata.metadata=none',
        'Content-Type': 'application/json;odata.metadata=none',
        'IF-MATCH': etag,
        'X-HTTP-Method': 'MERGE'
      },
      body: JSON.stringify(payload)
    }
  );

  if (response.status === HTTP_PRECONDITION_FAILED) {
    throw createConflictError();
  }

  if (!response.ok) {
    const errorText: string = await response.text();
    throw new Error('Không thể cập nhật dữ liệu trong SharePoint list ' + listTitle + '. Response: ' + errorText);
  }
}

export async function deleteListItemById(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  listTitle: string,
  itemId: number,
  etag: string = '*'
): Promise<void> {
  const requestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items(" +
    String(itemId) +
    ')';
  const response: SPHttpClientResponse = await spHttpClient.post(
    requestUrl,
    SPHttpClient.configurations.v1,
    {
      headers: {
        Accept: 'application/json;odata.metadata=none',
        'IF-MATCH': etag,
        'X-HTTP-Method': 'DELETE'
      }
    }
  );

  if (response.status === HTTP_PRECONDITION_FAILED) {
    throw createConflictError();
  }

  if (!response.ok) {
    const errorText: string = await response.text();
    throw new Error('Không thể xóa dữ liệu trong SharePoint list ' + listTitle + '. Response: ' + errorText);
  }
}

export async function getListItems(
  siteUrl: string,
  spHttpClient: SPHttpClient,
  listTitle: string,
  selectFields: string[],
  filterQuery?: string,
  includeEtag: boolean = false
): Promise<TSharePointItem[]> {
  const selectQuery: string = selectFields.length ? '&$select=' + selectFields.join(',') : '';
  const baseRequestUrl: string =
    siteUrl.replace(/\/$/, '') +
    "/_api/web/lists/getbytitle('" +
    encodeURIComponent(listTitle) +
    "')/items?$top=5000" +
    selectQuery +
    (filterQuery ? '&$filter=' + encodeURIComponent(filterQuery) : '');
  const collectedItems: TSharePointItem[] = [];
  let nextRequestUrl: string | undefined = baseRequestUrl;

  while (nextRequestUrl) {
    const response: SPHttpClientResponse = await getWithRetry(
      spHttpClient,
      nextRequestUrl,
      'application/json;odata.metadata=' + (includeEtag ? 'minimal' : 'none')
    );

    if (!response.ok) {
      const errorText: string = await response.text();
      throw new Error('Không thể đọc dữ liệu từ SharePoint list ' + listTitle + '. Response: ' + errorText);
    }

    const json: { value?: TSharePointItem[]; '@odata.nextLink'?: string } = (await response.json()) as {
      value?: TSharePointItem[];
      '@odata.nextLink'?: string;
    };

    if (Array.isArray(json.value)) {
      collectedItems.push(...json.value);
    }

    nextRequestUrl = typeof json['@odata.nextLink'] === 'string' ? json['@odata.nextLink'] : undefined;
  }

  return collectedItems;
}
