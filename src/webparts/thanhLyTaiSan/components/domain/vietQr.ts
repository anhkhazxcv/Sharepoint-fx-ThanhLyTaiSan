export const DEFAULT_QR_BANK_SLUG: string = 'techcombank';
const DEFAULT_QR_TEMPLATE: string = 'compact2';

export function buildVietQrImageUrl(
  bankSlug: string,
  accountNumber: string,
  template: string = DEFAULT_QR_TEMPLATE,
  amount?: number,
  addInfo?: string,
  accountName?: string
): string {
  if (!accountNumber) {
    return '';
  }

  const normalizedBankSlug: string = bankSlug || DEFAULT_QR_BANK_SLUG;
  const normalizedTemplate: string = template || DEFAULT_QR_TEMPLATE;
  const queryParts: string[] = [];

  if (typeof amount === 'number' && !isNaN(amount) && amount > 0) {
    queryParts.push('amount=' + encodeURIComponent(String(Math.round(amount))));
  }

  if (addInfo) {
    queryParts.push('addInfo=' + encodeURIComponent(addInfo));
  }

  if (accountName) {
    queryParts.push('accountName=' + encodeURIComponent(accountName));
  }

  return (
    'https://img.vietqr.io/image/' +
    normalizedBankSlug +
    '-' +
    accountNumber +
    '-' +
    normalizedTemplate +
    '.png' +
    (queryParts.length ? '?' + queryParts.join('&') : '')
  );
}
