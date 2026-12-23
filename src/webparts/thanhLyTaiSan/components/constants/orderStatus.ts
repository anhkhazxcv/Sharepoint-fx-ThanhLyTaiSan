/**
 * Nguồn duy nhất của chuỗi trạng thái đơn hàng.
 * Giá trị được lưu nguyên văn trong SharePoint: đổi chữ là hỏng dữ liệu cũ.
 */
export const PAYMENT_STATUS = {
  pending: 'Chờ xác nhận',
  paid: 'Đã thanh toán'
} as const;

export const HANDOVER_STATUS = {
  notReady: 'Chưa bàn giao',
  waiting: 'Chờ bàn giao',
  done: 'Đã bàn giao'
} as const;
