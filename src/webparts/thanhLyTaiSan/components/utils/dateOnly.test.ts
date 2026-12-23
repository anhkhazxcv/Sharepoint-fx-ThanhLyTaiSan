import { formatDateOnly, parseDateOnly, parseTypedDate, toDateOnly } from './dateOnly';

describe('dateOnly', () => {
  it('đọc và ghi lại đúng ngày địa phương, không lệch múi giờ', () => {
    const date: Date = parseDateOnly('2026-01-05') as Date;
    expect(date.getDate()).toBe(5);
    expect(toDateOnly(date)).toBe('2026-01-05');
    expect(formatDateOnly(date)).toBe('05/01/2026');
  });

  it('nhận ngày gõ tay theo thứ tự ngày/tháng/năm', () => {
    expect(toDateOnly(parseTypedDate('5/1/2026') as Date)).toBe('2026-01-05');
    expect(toDateOnly(parseTypedDate(' 05-01-2026 ') as Date)).toBe('2026-01-05');
  });

  it('từ chối ngày không có thật', () => {
    expect(parseTypedDate('31/02/2026')).toBeUndefined();
    expect(parseTypedDate('hôm qua')).toBeUndefined();
    expect(parseDateOnly('')).toBeUndefined();
    expect(formatDateOnly(undefined)).toBe('');
  });
});
