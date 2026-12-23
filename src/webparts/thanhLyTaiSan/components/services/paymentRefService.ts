import type { SPHttpClient } from '@microsoft/sp-http';
import { LST_DON_HANG } from '../constants/sharePointLists';
import { getListItems, getStringValue, type TSharePointItem } from './sharePointListUtils';

/**
 * Cột "Số bút toán" trên lstDonHang (tạo bằng scriptSharePoint/Add-ThanhLyPaymentRefColumn.ps1).
 * Chỉ màn Đối soát đọc cột này, bằng request riêng: thiếu cột thì chỉ màn này bị ảnh hưởng,
 * không làm hỏng việc tải đơn ở các màn khác.
 */
export const PAYMENT_REF_FIELD: string = 'PaymentRef';

export interface IPaymentRefState {
  isColumnAvailable: boolean;
  /** orderId → các Số bút toán đã lưu, cách nhau bởi dấu phẩy. */
  refs: Record<string, string>;
}

export async function loadPaymentRefs(siteUrl: string, spHttpClient: SPHttpClient): Promise<IPaymentRefState> {
  let items: TSharePointItem[];

  try {
    items = await getListItems(siteUrl, spHttpClient, LST_DON_HANG, ['OrderId', PAYMENT_REF_FIELD]);
  } catch (error) {
    // SharePoint trả 400 khi $select có cột chưa tồn tại.
    if (String(error).indexOf(PAYMENT_REF_FIELD) >= 0) {
      return { isColumnAvailable: false, refs: {} };
    }
    throw error;
  }

  const refs: Record<string, string> = {};
  items.forEach((item: TSharePointItem): void => {
    const orderId: string = getStringValue(item, ['OrderId']);
    const ref: string = getStringValue(item, [PAYMENT_REF_FIELD]);
    if (orderId && ref) {
      refs[orderId] = ref;
    }
  });

  return { isColumnAvailable: true, refs };
}
