import { normalizeLabel, parseAmount, parseBankStatementRows, parseStatementDate } from './bankStatementParser';

// Dữ liệu giả, cùng bố cục với sao kê Techcombank: vài dòng thông tin rồi mới tới bảng giao dịch.
function techcombankLikeRows(): unknown[][] {
  return [
    ['NGÂN HÀNG TMCP DEMO', '', '', ''],
    ['SỔ PHỤ TÀI KHOẢN / ACCOUNT STATEMENT', '', '', ''],
    ['Số tài khoản/Acc No :', '', '11112222333344', '', 'Tổng ghi có/Credit sum :', 1000000],
    [],
    ['STT', 'Ngày / Date', 'Ngày KH thực hiện / Requesting date', 'Diễn giải / Details', 'Số bút toán / Txn No', 'TK đích / Desc Acc', 'Nợ / Debit', 'Có / Credit', 'Số dư / Bal.'],
    [1, '24/06/2026', '24/06/2026 15:53:36', 'muathanhly 800000000001', 'FT0001\\BNK', '111', '', 300000, 1],
    [2, '23/06/2026', '23/06/2026 10:00:00', 'QR - muathanhly 800000000002', 'FT0002\\BNK', '111', '', 200000, 2],
    [3, '23/06/2026', '23/06/2026 09:00:00', 'phi dich vu', 'FT0003\\BNK', '111', 11000, '', 3],
    [4, '22/06/2026', '22/06/2026 09:00:00', 'muathanhly 800000000002', 'FT0002\\BNK', '111', '', 200000, 2],
    ['', '', '', 'Tổng cộng', '', '', '', 500000, '']
  ];
}

describe('bankStatementParser', () => {
  it('finds the header row and columns by name, reads only credits and skips duplicates', () => {
    const result = parseBankStatementRows(techcombankLikeRows());

    expect(result.errorMessage).toBe('');
    expect(result.accountNumber).toBe('11112222333344');
    expect(result.transactions.map((transaction) => transaction.txnNo)).toEqual(['FT0001\\BNK', 'FT0002\\BNK']);
    expect(result.duplicateCount).toBe(1);
    expect(result.transactions[0].credit).toBe(300000);
    expect(result.transactions[0].details).toBe('muathanhly 800000000001');
    expect(result.transactions[0].date).toEqual(new Date(2026, 5, 24, 15, 53, 36));
  });

  it('still works when columns are reordered, renamed in English and extra columns are added', () => {
    const rows: unknown[][] = [
      ['Account No', '99990000'],
      ['Credit', 'Extra column', 'Reference', 'Description', 'Date'],
      ['1.500.000', 'x', 'FT9', 'muathanhly 800000000009', '01/07/2026']
    ];

    const result = parseBankStatementRows(rows);

    expect(result.errorMessage).toBe('');
    expect(result.accountNumber).toBe('99990000');
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].credit).toBe(1500000);
    expect(result.transactions[0].txnNo).toBe('FT9');
    expect(result.transactions[0].date).toEqual(new Date(2026, 6, 1));
  });

  it('skips a header row repeated in the middle of a stitched file', () => {
    const rows: unknown[][] = techcombankLikeRows();
    rows.splice(6, 0, rows[4]);

    const result = parseBankStatementRows(rows);

    expect(result.transactions).toHaveLength(2);
  });

  it('reports the missing required columns and the headers it saw', () => {
    const result = parseBankStatementRows([['Ngày', 'Diễn giải', 'Có']]);

    expect(result.transactions).toHaveLength(0);
    expect(result.errorMessage).toContain('Số bút toán');
    expect(result.headerLabels).toEqual(['Ngày', 'Diễn giải', 'Có']);
  });

  it('refuses to guess when two columns mean the same required thing', () => {
    const result = parseBankStatementRows([['Diễn giải', 'Số bút toán', 'Có', 'Credit']]);

    expect(result.errorMessage).toContain('Có / Credit');
  });

  it('keeps going when only optional columns are ambiguous, or a row above the header looks ambiguous', () => {
    const result = parseBankStatementRows([
      ['Credit', 'Có'],
      ['Diễn giải', 'Số bút toán', 'Có', 'Ngày giao dịch', 'Ngày hạch toán'],
      ['muathanhly 800000000001', 'FT1', 100, '02/07/2026', '03/07/2026']
    ]);

    expect(result.errorMessage).toBe('');
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].date).toEqual(new Date(2026, 6, 2));
  });

  it('does not treat a sentence containing "có" as the credit column', () => {
    const result = parseBankStatementRows([
      ['Chúng tôi có ghi có cho quý khách'],
      ['Diễn giải', 'Số bút toán', 'Có'],
      ['muathanhly 800000000001', 'FT1', 100]
    ]);

    expect(result.errorMessage).toBe('');
    expect(result.transactions).toHaveLength(1);
  });

  it('parses amounts and dates in the formats banks use', () => {
    expect(parseAmount(200000)).toBe(200000);
    expect(parseAmount('1.000.000')).toBe(1000000);
    expect(parseAmount('1,000,000')).toBe(1000000);
    expect(parseAmount('1 000 000')).toBe(1000000);
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('300,000.00')).toBe(300000);
    expect(parseAmount('300.000,00')).toBe(300000);
    expect(parseAmount('1.000')).toBe(1000);
    expect(parseStatementDate('05/03/2026 08:09')).toEqual(new Date(2026, 2, 5, 8, 9, 0));
    expect(parseStatementDate(46197)).toEqual(new Date(2026, 5, 24));
    expect(parseStatementDate('không phải ngày')).toBeUndefined();
    expect(normalizeLabel('Số bút toán / Txn No')).toBe('so but toan / txn no');
  });
});
