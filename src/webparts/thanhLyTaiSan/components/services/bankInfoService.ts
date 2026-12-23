import type { IBankInfoRecord } from '../types';
import { SPHttpClient } from '@microsoft/sp-http';
import { getListItems, getStringValue, type TSharePointItem } from './sharePointListUtils';

import { LST_THONG_TIN_NGAN_HANG } from '../constants/sharePointLists';

export async function getBankInfoFromSharePoint(
  siteUrl: string,
  spHttpClient: SPHttpClient
): Promise<IBankInfoRecord | undefined> {
  const items: TSharePointItem[] = await getListItems(
    siteUrl,
    spHttpClient,
    LST_THONG_TIN_NGAN_HANG,
    ['NamePeople', 'STK'],
    undefined
  );

  if (!items.length) {
    return undefined;
  }

  return {
    legalEntity: getStringValue(items[0], ['NamePeople'], ''),
    accountNumber: getStringValue(items[0], ['STK'], '')
  };
}

export async function getAllBankInfoByLegalEntity(
  siteUrl: string,
  spHttpClient: SPHttpClient
): Promise<Record<string, IBankInfoRecord>> {
  const items: TSharePointItem[] = await getListItems(
    siteUrl,
    spHttpClient,
    LST_THONG_TIN_NGAN_HANG,
    ['NamePeople', 'STK'],
    undefined
  );
  const result: Record<string, IBankInfoRecord> = {};

  items.forEach(function (item: TSharePointItem): void {
    const legalEntity: string = getStringValue(item, ['NamePeople'], '');
    const key: string = legalEntity;

    result[key] = {
      legalEntity,
      accountNumber: getStringValue(item, ['STK'], '')
    };
  });

  return result;
}
