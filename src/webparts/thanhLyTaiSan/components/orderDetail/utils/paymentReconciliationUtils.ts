import type { IBankTransaction } from '../../services/bankStatementParser';
import type { IOrderDetail, IOrderItem } from '../types';

export const PAYMENT_PENDING: string = 'Chờ xác nhận';
export const PAYMENT_PAID: string = 'Đã thanh toán';
const ORDER_CODE_LENGTH: number = 12;

export type TReconcileGroup = 'matched' | 'mismatch' | 'needsSelection' | 'processed' | 'unrelated';

export interface IReconcileEntry {
  key: string;
  group: TReconcileGroup;
  transactions: IBankTransaction[];
  /** Tổng tiền vào của các giao dịch trong dòng. */
  receivedAmount: number;
  order?: IOrderDetail;
  /** Số tiền đơn phải chuyển vào tài khoản của file sao kê. */
  expectedAmount: number;
  /** Được phép xác nhận ở màn đối soát (khớp, hoặc chuyển thừa). */
  canConfirm: boolean;
  /** Tick sẵn: chỉ khi khớp chính xác. */
  preselected: boolean;
  note: string;
  /** Đơn gợi ý cho giao dịch cần chọn đơn, gợi ý mạnh nhất trước. */
  candidates: IOrderDetail[];
  suggestedOrderId?: string;
}

export interface IReconcileResult {
  entries: IReconcileEntry[];
  /** Đơn chờ xác nhận đặt trong kỳ của file mà không có giao dịch nào khớp. */
  unpaidWithoutTransfer: IOrderDetail[];
}

export interface IReconcileOptions {
  /** Số tài khoản trong file sao kê (chỉ chữ số); rỗng nếu không xác định được. */
  accountNumber: string;
  /** Số bút toán đã lưu trên đơn: orderId → "FT1, FT2". */
  paymentRefs: Record<string, string>;
}

export function normalizeAccountNumber(value: string | undefined): string {
  return String(value || '').replace(/\D/g, '');
}

export function splitPaymentRefs(value: string | undefined): string[] {
  return String(value || '')
    .split(/[,;\s]+/)
    .map((ref: string) => ref.trim())
    .filter((ref: string) => !!ref);
}

function compactText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Mã đơn có trong nội dung chuyển khoản. Ngân hàng chèn dấu cách vào giữa mã và thêm số của họ,
 * nên: bỏ khoảng trắng, trượt cửa sổ 12 chữ số trên mọi dãy số, chỉ nhận mã có thật trong hệ thống.
 */
export function findOrderCodesInDetails(details: string, knownOrderCodes: Record<string, boolean>): string[] {
  const compact: string = details.toLowerCase().replace(/\s+/g, '');
  // Khớp với buildTransferContent trong workspace/orderMappers.ts: "muathanhly <mã 12 số>".
  const keywordMatch: RegExpMatchArray | null = compact.match(/muathanhly(\d{12})/);
  if (keywordMatch && knownOrderCodes[keywordMatch[1]]) {
    return [keywordMatch[1]];
  }

  const found: string[] = [];
  (compact.match(/\d+/g) || []).forEach((run: string): void => {
    for (let start: number = 0; start + ORDER_CODE_LENGTH <= run.length; start += 1) {
      const candidate: string = run.substr(start, ORDER_CODE_LENGTH);
      if (knownOrderCodes[candidate] && found.indexOf(candidate) < 0) {
        found.push(candidate);
      }
    }
  });
  return found;
}

/** Phần tiền của đơn chuyển vào tài khoản này. Không biết tài khoản thì dùng tổng đơn. */
export function getExpectedAmount(order: IOrderDetail, accountNumber: string): number {
  if (!accountNumber) {
    return order.totalAmount;
  }

  return order.items
    .filter((item: IOrderItem): boolean => normalizeAccountNumber(item.bankAccountNumber) === accountNumber)
    .reduce((sum: number, item: IOrderItem): number => sum + item.amount, 0);
}

function getOrderAccounts(order: IOrderDetail): string[] {
  const accounts: string[] = [];
  order.items.forEach((item: IOrderItem): void => {
    const account: string = normalizeAccountNumber(item.bankAccountNumber);
    if (accounts.indexOf(account) < 0) {
      accounts.push(account);
    }
  });
  return accounts;
}

function formatMoney(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ';
}

function sumCredits(transactions: IBankTransaction[]): number {
  return transactions.reduce((sum: number, transaction: IBankTransaction): number => sum + transaction.credit, 0);
}

function buildOrderEntry(order: IOrderDetail, transactions: IBankTransaction[], options: IReconcileOptions): IReconcileEntry {
  const receivedAmount: number = sumCredits(transactions);
  const expectedAmount: number = getExpectedAmount(order, options.accountNumber);
  const savedRefs: string[] = splitPaymentRefs(options.paymentRefs[order.orderId]);
  const base: IReconcileEntry = {
    key: 'order|' + order.orderId,
    group: 'matched',
    transactions,
    receivedAmount,
    order,
    expectedAmount,
    canConfirm: false,
    preselected: false,
    note: '',
    candidates: []
  };

  if (order.paymentStatus === PAYMENT_PAID) {
    const isSameRef: boolean = transactions.every((transaction: IBankTransaction): boolean => savedRefs.indexOf(transaction.txnNo) >= 0);
    return {
      ...base,
      group: 'processed',
      note: isSameRef ? 'Đã xác nhận bằng giao dịch này.' : 'Đơn đã thanh toán trước đó. Kiểm tra người mua có chuyển 2 lần không.'
    };
  }

  if (order.paymentStatus !== PAYMENT_PENDING) {
    return { ...base, group: 'processed', note: 'Đơn đang ở trạng thái "' + order.paymentStatus + '".' };
  }

  const accounts: string[] = getOrderAccounts(order);
  if (accounts.length > 1) {
    return {
      ...base,
      group: 'mismatch',
      note: 'Đơn chuyển vào ' + String(accounts.length) + ' tài khoản; file này chỉ chứng minh một phần. Xác nhận trong trang chi tiết đơn.'
    };
  }

  if (options.accountNumber && expectedAmount === 0) {
    return { ...base, group: 'mismatch', note: 'Đơn không chuyển vào tài khoản của file sao kê này.' };
  }

  if (receivedAmount === expectedAmount) {
    return { ...base, group: 'matched', canConfirm: true, preselected: true };
  }

  if (receivedAmount > expectedAmount) {
    return {
      ...base,
      group: 'mismatch',
      canConfirm: true,
      note: 'Chuyển thừa ' + formatMoney(receivedAmount - expectedAmount) + '.'
    };
  }

  return {
    ...base,
    group: 'mismatch',
    note: 'Chuyển thiếu ' + formatMoney(expectedAmount - receivedAmount) + '. Liên hệ người mua.'
  };
}

function emailKey(email: string | undefined): string {
  return compactText(String(email || ''));
}

/** Gợi ý: nội dung chứa email người mua (đã bỏ dấu câu), hoặc phần đầu mã đơn bị ngân hàng cắt. */
function rankCandidates(transaction: IBankTransaction, candidates: IOrderDetail[]): IOrderDetail[] {
  const detailsKey: string = compactText(transaction.details);
  const digitRuns: string[] = transaction.details.replace(/\s+/g, '').match(/\d{5,}/g) || [];

  function score(order: IOrderDetail): number {
    let value: number = 0;
    const key: string = emailKey(order.buyerEmail);
    if (key && detailsKey.indexOf(key) >= 0) {
      value += 2;
    }
    if (digitRuns.some((run: string): boolean => order.orderCode.indexOf(run) === 0)) {
      value += 1;
    }
    return value;
  }

  return candidates
    .map((order: IOrderDetail, index: number) => ({ order, index, score: score(order) }))
    .sort((a, b): number => b.score - a.score || a.index - b.index)
    .map((entry) => entry.order);
}

function isWithinStatementPeriod(order: IOrderDetail, from: Date | undefined, to: Date | undefined): boolean {
  if (!from || !to) {
    return false;
  }

  const time: number = new Date(order.purchaseDate).getTime();
  const start: Date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end: Date = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999);
  return !isNaN(time) && time >= start.getTime() && time <= end.getTime();
}

export function reconcileTransactions(
  transactions: IBankTransaction[],
  orders: IOrderDetail[],
  options: IReconcileOptions
): IReconcileResult {
  const knownOrderCodes: Record<string, boolean> = {};
  const orderByCode: Record<string, IOrderDetail> = {};
  orders.forEach((order: IOrderDetail): void => {
    knownOrderCodes[order.orderCode] = true;
    orderByCode[order.orderCode] = order;
  });

  // Số bút toán đã dùng cho đơn nào.
  const usedRefs: Record<string, string> = {};
  Object.keys(options.paymentRefs).forEach((orderId: string): void => {
    splitPaymentRefs(options.paymentRefs[orderId]).forEach((ref: string): void => {
      usedRefs[ref] = orderId;
    });
  });

  const transactionsByOrder: Record<string, IBankTransaction[]> = {};
  const orderSequence: string[] = [];
  const entries: IReconcileEntry[] = [];
  const unmatched: IBankTransaction[] = [];
  const multiCode: { transaction: IBankTransaction; codes: string[] }[] = [];

  transactions.forEach((transaction: IBankTransaction): void => {
    const usedByOrderId: string | undefined = usedRefs[transaction.txnNo];
    const codes: string[] = findOrderCodesInDetails(transaction.details, knownOrderCodes);

    if (usedByOrderId && codes.indexOf(usedByOrderId) < 0) {
      const usedOrder: IOrderDetail | undefined = orders.filter((order: IOrderDetail) => order.orderId === usedByOrderId)[0];
      entries.push({
        key: 'txn|' + transaction.txnNo,
        group: 'processed',
        transactions: [transaction],
        receivedAmount: transaction.credit,
        order: usedOrder,
        expectedAmount: usedOrder ? getExpectedAmount(usedOrder, options.accountNumber) : 0,
        canConfirm: false,
        preselected: false,
        note: 'Giao dịch này đã dùng để xác nhận đơn ' + usedByOrderId + '.',
        candidates: []
      });
      return;
    }

    if (codes.length === 1) {
      const orderCode: string = codes[0];
      if (!transactionsByOrder[orderCode]) {
        transactionsByOrder[orderCode] = [];
        orderSequence.push(orderCode);
      }
      transactionsByOrder[orderCode].push(transaction);
      return;
    }

    if (codes.length > 1) {
      multiCode.push({ transaction, codes });
      return;
    }

    unmatched.push(transaction);
  });

  orderSequence.forEach((orderCode: string): void => {
    entries.push(buildOrderEntry(orderByCode[orderCode], transactionsByOrder[orderCode], options));
  });

  const matchedOrderIds: Record<string, boolean> = {};
  orderSequence.forEach((orderCode: string): void => {
    matchedOrderIds[orderByCode[orderCode].orderId] = true;
  });

  // Đơn có thể gán tay: chờ xác nhận, chưa khớp với giao dịch nào, chuyển vào đúng một tài khoản.
  const assignableOrders: IOrderDetail[] = orders.filter(
    (order: IOrderDetail): boolean =>
      order.paymentStatus === PAYMENT_PENDING && !matchedOrderIds[order.orderId] && getOrderAccounts(order).length === 1
  );

  function isAssignableFor(order: IOrderDetail, credit: number): boolean {
    return assignableOrders.indexOf(order) >= 0 && getExpectedAmount(order, options.accountNumber) === credit;
  }

  // Nhiều mã đơn trong một nội dung: chỉ cho chọn trong số các mã đó, và cũng phải qua đủ điều kiện như gán tay.
  multiCode.forEach((item: { transaction: IBankTransaction; codes: string[] }): void => {
    const candidates: IOrderDetail[] = item.codes
      .map((code: string) => orderByCode[code])
      .filter((order: IOrderDetail) => isAssignableFor(order, item.transaction.credit));

    entries.push({
      key: 'txn|' + item.transaction.txnNo,
      group: candidates.length ? 'needsSelection' : 'mismatch',
      transactions: [item.transaction],
      receivedAmount: item.transaction.credit,
      expectedAmount: 0,
      canConfirm: false,
      preselected: false,
      note: candidates.length
        ? 'Nội dung chứa ' + String(item.codes.length) + ' mã đơn (' + item.codes.join(', ') + '). Chọn đơn đúng.'
        : 'Nội dung chứa các mã ' + item.codes.join(', ') + ' nhưng không đơn nào chờ xác nhận với đúng số tiền này.',
      candidates
    });
  });

  unmatched.forEach((transaction: IBankTransaction): void => {
    const sameAmount: IOrderDetail[] = assignableOrders.filter(
      (order: IOrderDetail): boolean => getExpectedAmount(order, options.accountNumber) === transaction.credit
    );
    const ranked: IOrderDetail[] = rankCandidates(transaction, sameAmount);
    const top: IOrderDetail | undefined = ranked[0];
    const hasSuggestion: boolean =
      !!top &&
      (compactText(transaction.details).indexOf(emailKey(top.buyerEmail)) >= 0 ||
        (transaction.details.replace(/\s+/g, '').match(/\d{5,}/g) || []).some((run: string) => top.orderCode.indexOf(run) === 0));

    entries.push({
      key: 'txn|' + transaction.txnNo,
      group: ranked.length ? 'needsSelection' : 'unrelated',
      transactions: [transaction],
      receivedAmount: transaction.credit,
      expectedAmount: 0,
      canConfirm: false,
      preselected: false,
      note: ranked.length
        ? 'Không đọc được mã đơn. Chọn đơn có cùng số tiền.'
        : 'Không có mã đơn và không có đơn chờ xác nhận nào cùng số tiền.',
      candidates: ranked,
      suggestedOrderId: hasSuggestion && top ? top.orderId : undefined
    });
  });

  const dates: number[] = transactions
    .filter((transaction: IBankTransaction) => !!transaction.date)
    .map((transaction: IBankTransaction) => (transaction.date as Date).getTime());
  const from: Date | undefined = dates.length ? new Date(Math.min(...dates)) : undefined;
  const to: Date | undefined = dates.length ? new Date(Math.max(...dates)) : undefined;

  const unpaidWithoutTransfer: IOrderDetail[] = orders.filter(
    (order: IOrderDetail): boolean =>
      order.paymentStatus === PAYMENT_PENDING &&
      !matchedOrderIds[order.orderId] &&
      getExpectedAmount(order, options.accountNumber) > 0 &&
      isWithinStatementPeriod(order, from, to)
  );

  return { entries, unpaidWithoutTransfer };
}
