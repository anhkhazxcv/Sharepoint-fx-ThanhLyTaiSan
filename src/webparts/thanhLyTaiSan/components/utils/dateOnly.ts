function pad(value: number): string {
  return ('0' + String(value)).slice(-2);
}

function createDate(year: number, month: number, day: number): Date | undefined {
  const date: Date = new Date(year, month - 1, day);
  // Date tự cộng tràn (31/02 thành 03/03) nên phải so lại
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

/** Đọc `yyyy-MM-dd` thành ngày theo giờ địa phương. */
export function parseDateOnly(value: string | undefined): Date | undefined {
  const match: RegExpMatchArray | null = (value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? createDate(Number(match[1]), Number(match[2]), Number(match[3])) : undefined;
}

export function toDateOnly(date: Date): string {
  return String(date.getFullYear()) + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function formatDateOnly(date: Date | undefined): string {
  return date ? pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + String(date.getFullYear()) : '';
}

/** Đọc ngày người dùng gõ: 5/1/2026, 05-01-2026, 05.01.2026. */
export function parseTypedDate(value: string): Date | undefined {
  const match: RegExpMatchArray | null = value.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return match ? createDate(Number(match[3]), Number(match[2]), Number(match[1])) : undefined;
}
