jest.mock('../services/orderDeleteService', () => ({ deleteUnpaidTransactionOrder: jest.fn() }));
jest.mock('../services/orderTransactionService', () => ({
  updateOrderPaymentStatus: jest.fn(),
  updateTransactionStatus: jest.fn()
}));
jest.mock('../services/orderEditService', () => ({ editUnpaidOrder: jest.fn() }));
jest.mock('../services/auditLogService', () => ({ createOperationId: () => 'op', writeAuditLog: jest.fn() }));
jest.mock('../services/emailService', () => ({ sendOrderEmail: jest.fn() }));

import type { SPHttpClient } from '@microsoft/sp-http';
import { deleteUnpaidTransactionOrder } from '../services/orderDeleteService';
import { updateOrderPaymentStatus } from '../services/orderTransactionService';
import type { IOrderDetail, IUserTransactionRecord } from '../types';
import { confirmPaymentForOrder, handleDeleteOrders, type IOrderActionsContext } from './orderActions';

const deleteOrder = deleteUnpaidTransactionOrder as jest.Mock;

function record(orderId: string, paymentStatus: string = 'Chờ xác nhận'): IUserTransactionRecord {
  return {
    orderId,
    orderCode: orderId,
    buyerName: '',
    buyerEmail: '',
    purchaseDate: '',
    totalAmount: 0,
    totalQuantity: 0,
    status: 'Chưa bàn giao',
    paymentStatus,
    items: []
  };
}

function createContext(overrides: Partial<IOrderActionsContext> = {}): IOrderActionsContext {
  return {
    siteUrl: 'https://site',
    spHttpClient: {} as SPHttpClient,
    hasAdminRole: true,
    adminActionLoading: undefined,
    adminTransactionRecords: [record('1'), record('2'), record('3', 'Đã thanh toán')],
    currentAdminOrderId: undefined,
    getOrderById: () => undefined,
    updatePaymentStatusInState: jest.fn(),
    updateTransactionStatusInState: jest.fn(),
    setTransactionRecords: jest.fn(),
    setAdminTransactionRecords: jest.fn(),
    setAssets: jest.fn(),
    reloadAdminOrders: jest.fn(),
    navigateToAdminOrderList: jest.fn(),
    setAdminActionLoading: jest.fn(),
    showToast: jest.fn(),
    ...overrides
  };
}

describe('handleDeleteOrders', () => {
  beforeEach(() => {
    deleteOrder.mockReset();
    deleteOrder.mockResolvedValue({ restoredStock: [], unresolvedStock: [] });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('xóa lần lượt từng đơn, không chạy song song', async () => {
    let running: number = 0;
    let maxRunning: number = 0;
    deleteOrder.mockImplementation(async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await Promise.resolve();
      running -= 1;
      return { restoredStock: [], unresolvedStock: [] };
    });

    expect(await handleDeleteOrders(createContext(), ['1', '2'])).toEqual(['1', '2']);
    expect(maxRunning).toBe(1);
  });

  it('không bao giờ xóa đơn đã thanh toán', async () => {
    const context: IOrderActionsContext = createContext();
    expect(await handleDeleteOrders(context, ['1', '3'])).toEqual(['1']);
    expect(deleteOrder).toHaveBeenCalledTimes(1);
    expect(context.showToast).toHaveBeenCalledWith(expect.stringContaining('Không xóa được 1 đơn: 3'), 'error');
  });

  it('một đơn lỗi không chặn các đơn còn lại', async () => {
    deleteOrder.mockRejectedValueOnce(new Error('403'));
    const context: IOrderActionsContext = createContext();
    expect(await handleDeleteOrders(context, ['1', '2'])).toEqual(['2']);
    expect(context.setAdminActionLoading).toHaveBeenLastCalledWith(undefined);
  });

  it('báo rõ sản phẩm chưa hoàn được tồn kho', async () => {
    deleteOrder.mockResolvedValue({ restoredStock: [], unresolvedStock: [{ productCode: 'TS1', quantity: 2 }] });
    const context: IOrderActionsContext = createContext();
    await handleDeleteOrders(context, ['1', '2']);
    expect(context.showToast).toHaveBeenCalledWith(expect.stringContaining('TS1 (+4)'), 'error');
  });

  it('không làm gì khi không phải admin hoặc đang bận', async () => {
    expect(await handleDeleteOrders(createContext({ hasAdminRole: false }), ['1'])).toEqual([]);
    expect(await handleDeleteOrders(createContext({ adminActionLoading: 'payment' }), ['1'])).toEqual([]);
    expect(deleteOrder).not.toHaveBeenCalled();
  });
});

describe('confirmPaymentForOrder', () => {
  it('từ chối đơn đã thanh toán', async () => {
    const paidOrder = { orderId: '3', items: [{}], paymentStatus: 'Đã thanh toán', handoverStatus: 'Chờ bàn giao' };
    const context: IOrderActionsContext = createContext({ getOrderById: () => paidOrder as unknown as IOrderDetail });
    await expect(confirmPaymentForOrder(context, '3')).rejects.toThrow();
    expect(updateOrderPaymentStatus).not.toHaveBeenCalled();
  });
});
