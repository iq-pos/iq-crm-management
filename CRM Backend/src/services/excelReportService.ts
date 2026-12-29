import ExcelJS from 'exceljs';

function safeExcelText(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export async function buildExcelReportBuffer(params: {
  sheetName: string;
  columns: Array<{ header: string; key: string; width: number; numFmt?: string }>;
  rows: Array<Record<string, unknown>>;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IQ POS Sales CRM';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(params.sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = params.columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
    ...(c.numFmt ? { style: { numFmt: c.numFmt } } : {}),
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F46E5' },
  };
  headerRow.alignment = { vertical: 'middle' };
  headerRow.height = 24;

  for (const rawRow of params.rows) {
    const sanitized: Record<string, unknown> = {};
    for (const col of params.columns) {
      const val = rawRow[col.key];
      sanitized[col.key] = typeof val === 'number' ? val : safeExcelText(val);
    }
    sheet.addRow(sanitized);
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: params.columns.length },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
