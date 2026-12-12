import type { IOrderDetail } from '../orderDetail/types';
import { getPublicImageUrl, sendOrderEmail } from './emailService';

const WEBHOOK_URL: string = 'https://example.com/webhook';

function createOrder(): IOrderDetail {
  return {
    orderId: '261211000123',
    orderCode: '261211000123',
    buyerName: 'Nguyễn Văn A',
    purchaseDate: '2026-12-11T02:30:00.000Z',
    totalAmount: 3000000,
    currentStep: 'Thanh toán',
    paymentStatus: 'Chờ xác nhận',
    handoverStatus: 'Chưa bàn giao',
    items: [
      {
        id: '26121100012301',
        assetId: '1',
        assetCode: 'SP01',
        assetName: 'Màn hình',
        condition: 'Đã qua sử dụng',
        site: 'HN',
        legalEntity: 'MAG',
        quantity: 2,
        unitPrice: 1500000,
        amount: 3000000,
        imageUrl: 'https://cdn.example.com/sp01.png',
        barcode: ''
      }
    ]
  };
}

describe('emailService', () => {
  const originalFetch = window.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 202 });
    window.fetch = fetchMock;
  });

  afterEach(() => {
    window.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('gửi đủ dữ liệu email tạo đơn sang flow', () => {
    sendOrderEmail(WEBHOOK_URL, 'TaoDonHang', 'buyer@example.com', createOrder());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(WEBHOOK_URL);

    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload).toMatchObject({
      recipient: 'buyer@example.com',
      buyerName: 'Nguyễn Văn A',
      type: 'TaoDonHang',
      order: { orderCode: '261211000123', totalAmount: 3000000 },
      products: [
        {
          productName: 'Màn hình',
          variant: 'Đã qua sử dụng',
          quantity: 2,
          price: 1500000,
          imageUrl: 'https://cdn.example.com/sp01.png'
        }
      ]
    });
    expect(payload.order.orderDateTime).toContain('09:30');
  });

  it('không gửi khi thiếu người nhận hoặc chưa cấu hình webhook', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    sendOrderEmail(WEBHOOK_URL, 'TaoDonHang', undefined, createOrder());
    sendOrderEmail(undefined, 'TaoDonHang', 'buyer@example.com', createOrder());

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('không ném lỗi ra ngoài khi flow lỗi', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue({ ok: false, status: 500 });

    expect(() => sendOrderEmail(WEBHOOK_URL, 'TaoDonHang', 'buyer@example.com', createOrder())).not.toThrow();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('chỉ giữ link ảnh https công khai', () => {
    expect(getPublicImageUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(getPublicImageUrl('https://contoso.sharepoint.com/sites/a/b.png')).toBe('');
    expect(getPublicImageUrl('http://cdn.example.com/a.png')).toBe('');
    expect(getPublicImageUrl('data:image/svg+xml,abc')).toBe('');
    expect(getPublicImageUrl('https://cdn.example.com/a.png" onerror="x')).toBe('');
    expect(getPublicImageUrl('')).toBe('');
  });
});
