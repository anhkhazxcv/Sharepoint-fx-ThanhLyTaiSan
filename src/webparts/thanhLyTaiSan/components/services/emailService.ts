import type { IOrderDetail, IOrderItem } from '../orderDetail/types';

/** Phải khớp với các nhánh Switch của flow TLTS_SendMail. */
export type TOrderEmailType = 'TaoDonHang' | 'XacNhanThanhToan' | 'XacNhanBanGiao';

export interface IEmailProduct {
  productName: string;
  variant: string;
  quantity: number;
  price: number;
  /** Chỉ là link công khai; để trống thì email hiện ô nền thay ảnh. */
  imageUrl: string;
}

export interface IEmailOrder {
  orderCode: string;
  orderDateTime: string;
  totalAmount: number;
}

export interface ISendEmailOptions {
  recipient: string;
  buyerName: string;
  type: TOrderEmailType;
  order: IEmailOrder;
  products: IEmailProduct[];
}

function formatEmailOrderDateTime(value: string): string {
  const parsedDate: Date = new Date(value);

  if (isNaN(parsedDate.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh'
  }).format(parsedDate);
}

export async function sendEmail(webhookUrl: string, options: ISendEmailOptions): Promise<void> {
  const normalizedWebhookUrl: string = (webhookUrl || '').trim();

  if (!normalizedWebhookUrl) {
    // eslint-disable-next-line no-console
    console.warn('Bỏ qua gửi email: chưa cấu hình Power Automate Email Webhook URL.');
    return;
  }

  const payload: ISendEmailOptions = {
    ...options,
    order: {
      ...options.order,
      orderDateTime: formatEmailOrderDateTime(options.order.orderDateTime)
    }
  };

  const response = await fetch(normalizedWebhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error('Failed to send email via Power Automate: ' + String(response.status));
  }
}

/** Ảnh trong SharePoint cần đăng nhập nên không hiện được trong email: chỉ gửi link https công khai. */
export function getPublicImageUrl(imageUrl: string): string {
  const normalizedUrl: string = (imageUrl || '').trim();

  if (!/^https:\/\/[^\s"'<>]+$/i.test(normalizedUrl) || /^https:\/\/[^/?#]*\.sharepoint\.com([:/?#]|$)/i.test(normalizedUrl)) {
    return '';
  }

  return normalizedUrl;
}

/** Gửi email về đơn hàng ở nền: lỗi gửi email không được làm hỏng thao tác chính. */
export function sendOrderEmail(
  webhookUrl: string | undefined,
  type: TOrderEmailType,
  recipient: string | undefined,
  order: IOrderDetail
): void {
  if (!recipient) {
    return;
  }

  sendEmail(webhookUrl || '', {
    recipient,
    buyerName: order.buyerName,
    type,
    order: {
      orderCode: order.orderCode,
      orderDateTime: order.purchaseDate,
      totalAmount: order.totalAmount
    },
    products: order.items.map((item: IOrderItem): IEmailProduct => ({
      productName: item.assetName,
      variant: item.condition,
      quantity: item.quantity,
      price: item.unitPrice,
      imageUrl: getPublicImageUrl(item.imageUrl)
    }))
  }).catch((emailError: Error): void => {
    // eslint-disable-next-line no-console
    console.error('Không thể gửi email ' + type + ' cho đơn ' + order.orderCode, emailError);
  });
}
