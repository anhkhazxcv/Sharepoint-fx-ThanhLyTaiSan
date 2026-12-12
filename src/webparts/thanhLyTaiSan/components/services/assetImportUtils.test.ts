import {
  buildImportPlan,
  dedupeImportRowsByProductCode,
  mapImportRowToSharePointPayload,
  mapRawImportRow,
  parseAssetImportWorkbook,
  type IAssetImportRow
} from './assetImportUtils';

describe('assetImportUtils', () => {
  function createRow(overrides: Partial<IAssetImportRow> = {}): IAssetImportRow {
    return {
      productCode: 'TS001',
      productName: 'Tai san A',
      barcode: 'BC001',
      descriptionProduct: 'Mo ta',
      stock: 5,
      unitOfMeasure: 'Cai',
      inServiceDate: '2024-01-01',
      price: 100000,
      imageName: 'a.jpg',
      condition: 'Moi',
      legalEntity: 'MAG',
      site: 'HN',
      address: 'Ha Noi',
      isVisibleToBuyer: true,
      ...overrides
    };
  }

  it('parses Price from various Excel number formats', () => {
    const cases: Array<{ price: unknown; expected: number }> = [
      { price: 1500000, expected: 1500000 },
      { price: '1500000', expected: 1500000 },
      { price: '1.500.000', expected: 1500000 },
      { price: '1 500 000', expected: 1500000 },
      { price: '1.500.000 ₫', expected: 1500000 },
      { price: '', expected: 0 },
      { price: 'invalid', expected: 0 }
    ];

    cases.forEach(({ price, expected }: { price: unknown; expected: number }) => {
      const row = mapRawImportRow({
        ProductCode: 'TS-PRICE',
        Price: price
      });

      expect(row?.price).toBe(expected);
    });
  });

  it('maps SharePoint payload with parsed Price', () => {
    const row = mapRawImportRow({
      ProductCode: 'TS-PRICE',
      Price: '1.500.000'
    });
    const payload = mapImportRowToSharePointPayload(row as IAssetImportRow);

    expect(payload.Price).toBe(1500000);
    expect(payload).not.toHaveProperty('PriceBefore');
  });

  it('parses PriceBefore and writes it only when the column is present', () => {
    const formattedRow = mapRawImportRow({
      ProductCode: 'TS-BEFORE',
      PriceBefore: '1.500.000'
    });
    const emptyCellRow = mapRawImportRow({
      ProductCode: 'TS-BEFORE',
      PriceBefore: ''
    });
    const missingColumnPayload = mapImportRowToSharePointPayload(
      mapRawImportRow({
        ProductCode: 'TS-BEFORE',
        Price: 100000
      }) as IAssetImportRow
    );

    expect(formattedRow?.priceBefore).toBe(1500000);
    expect(mapImportRowToSharePointPayload(formattedRow as IAssetImportRow).PriceBefore).toBe(1500000);
    expect(emptyCellRow?.priceBefore).toBe(0);
    expect(mapImportRowToSharePointPayload(emptyCellRow as IAssetImportRow).PriceBefore).toBe(0);
    expect(missingColumnPayload).not.toHaveProperty('PriceBefore');
  });

  it('parses Stock from formatted strings', () => {
    const row = mapRawImportRow({
      ProductCode: 'TS-STOCK',
      Stock: '1.234'
    });

    expect(row?.stock).toBe(1234);
  });

  it('maps SharePoint payload with DescriptionProduct', () => {
    const payload = mapImportRowToSharePointPayload(createRow({ descriptionProduct: 'Mo ta san pham' }));

    expect(payload.DescriptionProduct).toBe('Mo ta san pham');
    expect(payload).not.toHaveProperty('Description');
  });

  it('sends null for a blank InServiceDate and keeps a real date', () => {
    ['', '   ', undefined].forEach((inServiceDate: string | undefined) => {
      const row = mapRawImportRow({ ProductCode: 'TS-DATE', InServiceDate: inServiceDate });

      expect(mapImportRowToSharePointPayload(row as IAssetImportRow).InServiceDate).toBe(null);
    });

    const rowWithoutColumn = mapRawImportRow({ ProductCode: 'TS-DATE' });

    expect(mapImportRowToSharePointPayload(rowWithoutColumn as IAssetImportRow).InServiceDate).toBe(null);
    expect(mapImportRowToSharePointPayload(createRow()).InServiceDate).toBe('2024-01-01');
  });

  it('keeps the exact Excel date without shifting a day by timezone', async () => {
    const XLSX = await import(/* webpackChunkName: 'xlsx-import' */ 'xlsx');
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['ProductCode', 'InServiceDate'],
      ['TS-1', { t: 'n', v: 45911, z: 'dd/mm/yyyy' }],
      ['TS-2', { t: 'n', v: 43831, z: 'dd/mm/yyyy' }],
      ['TS-3', '']
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
    const parsed = await parseAssetImportWorkbook(
      XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    );

    expect(parsed.rows.map((row: IAssetImportRow) => row.inServiceDate)).toEqual(['2025-09-11', '2020-01-01', '']);
  });

  it('reads text dates as day/month/year', () => {
    const cases: Array<[string, string]> = [
      ['11/09/2025', '2025-09-11'],
      ['25/09/2025', '2025-09-25'],
      ['2025-09-11', '2025-09-11'],
      ['31/02/2025', '31/02/2025']
    ];

    cases.forEach(([value, expected]: [string, string]) => {
      expect(mapRawImportRow({ ProductCode: 'TS-DATE', InServiceDate: value })?.inServiceDate).toBe(expected);
    });
  });

  it('maps only supported headers including IsVisibleToBuyer', () => {
    const row = mapRawImportRow({
      ProductCode: 'TS002',
      ProductName: 'Tai san B',
      IsVisibleToBuyer: 'No',
      IsVisible: 'Yes'
    });

    expect(row).toBeDefined();
    expect(row?.productCode).toBe('TS002');
    expect(row?.isVisibleToBuyer).toBe(false);
  });

  it('skips rows without ProductCode', () => {
    expect(mapRawImportRow({ ProductName: 'Khong co ma' })).toBeUndefined();
  });

  it('builds insert and update operations by ProductCode', () => {
    const rows: IAssetImportRow[] = [
      createRow({ productCode: 'TS001' }),
      createRow({ productCode: 'TS002' }),
      createRow({ productCode: 'TS003' })
    ];
    const existingMap: Map<string, number> = new Map<string, number>([['TS002', 12]]);

    const plan = buildImportPlan(rows, existingMap);

    expect(plan.insertCount).toBe(2);
    expect(plan.updateCount).toBe(1);
    expect(plan.operations).toHaveLength(3);
    expect(plan.operations[1]).toEqual({
      type: 'update',
      productCode: 'TS002',
      itemId: 12,
      payload: mapImportRowToSharePointPayload(rows[1])
    });
  });

  it('dedupes duplicate ProductCode keeping the last row', () => {
    const dedupedRows: IAssetImportRow[] = dedupeImportRowsByProductCode([
      createRow({ productCode: 'TS001', stock: 1 }),
      createRow({ productCode: 'TS001', stock: 9 })
    ]);

    expect(dedupedRows).toHaveLength(1);
    expect(dedupedRows[0].stock).toBe(9);
  });
});
