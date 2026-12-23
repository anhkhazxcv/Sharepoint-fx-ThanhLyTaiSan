export interface IAssetItem {
  id: string;
  assetCode: string;
  assetName: string;
  condition: string;
  site: string;
  address: string;
  legalEntity: string;
  quantity: number;
  unitOfMeasure: string;
  price: number;
  priceBefore: number;
  imageUrl: string;
  barcode: string;
  inServiceDate: string;
  statusText: string;
  isVisibleToBuyer: boolean;
}

export interface ICartItem {
  productCode: string;
  assetId: string;
  assetName: string;
  condition: string;
  site: string;
  legalEntity: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl: string;
  barcode: string;
  maxQuantity: number;
}

export interface IAssetFilters {
  condition: string;
  site: string;
  address: string;
}

export type TProcessStep = 'Đăng ký' | 'Thanh toán' | 'Bàn giao' | 'Hoàn tất';

export interface IOrderItem {
  id: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  condition: string;
  site: string;
  legalEntity: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  imageUrl: string;
  barcode: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  qrImageUrl?: string;
  transferContent?: string;
}

export interface IOrderDetail {
  orderId: string;
  orderCode: string;
  buyerName: string;
  buyerEmail?: string;
  purchaseDate: string;
  totalAmount: number;
  currentStep: TProcessStep;
  paymentStatus: string;
  handoverStatus: string;
  items: IOrderItem[];
}

export interface IUserTransactionLineRecord {
  productCode: string;
  legalEntity: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface IUserTransactionRecord {
  orderId: string;
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  purchaseDate: string;
  totalAmount: number;
  totalQuantity: number;
  status: string;
  paymentStatus: string;
  items: IUserTransactionLineRecord[];
}

export interface ICartLineRecord {
  productCode: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface IBankInfoRecord {
  legalEntity: string;
  accountNumber: string;
}

export interface IOrderLineChange {
  productCode: string;
  /** Số lượng admin nhìn thấy khi mở hộp thoại, dùng để phát hiện đơn đã bị người khác sửa. */
  currentQuantity: number;
  /** 0 nghĩa là bỏ sản phẩm khỏi đơn. */
  nextQuantity: number;
}

export interface IStockReturn {
  productCode: string;
  quantity: number;
}

export interface IAssetImportResult {
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
  totalRows: number;
}

export interface IAuditLogFilters {
  /** Khớp chính xác mã đơn, mã sản phẩm hoặc mã thao tác. */
  searchCode: string;
  onlyIssues: boolean;
  action: string;
}

export interface IAuditLogPage {
  records: IAuditLogRecord[];
  nextPageUrl?: string;
}

export interface IAuditLogRecord {
  id: number;
  created: string;
  userName: string;
  action: string;
  result: string;
  operationId: string;
  orderId: string;
  productCode: string;
  stockBefore?: number;
  quantityChange?: number;
  stockAfter?: number;
  detail: string;
}

export interface IBankAccount {
  id: number;
  etag: string;
  legalEntity: string;
  accountNumber: string;
}

/** Số bút toán ngân hàng dùng để xác nhận (từ màn Đối soát). */
export interface IPaymentConfirmation {
  paymentRef: string;
  expectedTotalAmount: number;
}

/** `done` dành cho trạng thái kết thúc (Đã thanh toán, Đã bàn giao): nền đặc. */
export type TStatusBadgeVariant = 'success' | 'done' | 'warning' | 'neutral' | 'danger';

export interface IFilterChip {
  key: string;
  label: string;
}
