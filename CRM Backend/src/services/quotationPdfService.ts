import PDFDocument from 'pdfkit';
import { AppError } from '../utils/AppError.js';

export interface QuotationLineInput {
  itemName: string;
  category: string;
  quantity: number;
  unitPrice: number;
}

export interface ComputedQuotationLine extends QuotationLineInput {
  lineTotal: number;
}

export interface QuotationTotalsResult {
  items: ComputedQuotationLine[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Authoritative server-side quotation total calculator.
 * Never trusts client-provided subtotal, taxAmount, or totalAmount.
 */
export function computeQuotationTotals(
  rawItems: QuotationLineInput[],
  rawDiscount: number,
  rawTaxRate: number,
): QuotationTotalsResult {
  const items: ComputedQuotationLine[] = rawItems.map((item) => ({
    ...item,
    quantity: round2(item.quantity),
    unitPrice: round2(item.unitPrice),
    lineTotal: round2(item.quantity * item.unitPrice),
  }));

  const subtotal = round2(items.reduce((sum, it) => sum + it.lineTotal, 0));
  const discountAmount = round2(rawDiscount);

  if (discountAmount < 0 || discountAmount > subtotal) {
    throw new AppError(
      'Discount amount must be between 0 and the quotation subtotal.',
      400,
      'INVALID_DISCOUNT',
    );
  }

  const taxRate = round2(rawTaxRate);
  const taxable = round2(subtotal - discountAmount);
  const taxAmount = round2(taxable * (taxRate / 100));
  const totalAmount = round2(taxable + taxAmount);

  return {
    items,
    subtotal,
    discountAmount,
    taxRate,
    taxAmount,
    totalAmount,
  };
}

export interface QuotationPdfData {
  quoteNumber: string;
  status: string;
  createdAt: string;
  validUntil: string | null;
  clientName: string;
  clientContact: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  clientCity: string | null;
  preparedBy: string;
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  terms: string | null;
  items: Array<{
    itemName: string;
    category: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

function formatMoney(val: number): string {
  return `INR ${val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildQuotationPdfBuffer(data: QuotationPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    // Branded Header Banner
    doc.rect(0, 0, doc.page.width, 96).fill('#1E293B');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(22)
      .text('IQ POS Sales CRM', 48, 30);
    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(10)
      .text('Retail & Restaurant Point-of-Sale Solutions', 48, 58);

    doc
      .fillColor('#818CF8')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('QUOTATION', 380, 32, { width: 165, align: 'right' });
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(data.quoteNumber, 380, 50, { width: 165, align: 'right' });

    // Meta + Client Block
    const topY = 122;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10).text('PREPARED FOR', 48, topY);
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(data.clientName, 48, topY + 16);
    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    let clientY = topY + 33;
    if (data.clientContact) {
      doc.text(`Attn: ${data.clientContact}`, 48, clientY);
      clientY += 14;
    }
    if (data.clientPhone) {
      doc.text(`Phone: ${data.clientPhone}`, 48, clientY);
      clientY += 14;
    }
    if (data.clientEmail) {
      doc.text(`Email: ${data.clientEmail}`, 48, clientY);
      clientY += 14;
    }
    if (data.clientCity) {
      doc.text(data.clientCity, 48, clientY);
    }

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10).text('QUOTE DETAILS', 340, topY);
    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    doc.text(`Issue Date: ${data.createdAt.slice(0, 10)}`, 340, topY + 16);
    doc.text(`Valid Until: ${data.validUntil ?? '15 days from issue'}`, 340, topY + 31);
    doc.text(`Status: ${data.status.toUpperCase()}`, 340, topY + 46);
    doc.text(`Prepared By: ${data.preparedBy}`, 340, topY + 61);

    // Line items table header
    let y = 228;
    doc.rect(48, y, 499, 26).fill('#EEF2FF');
    doc.fillColor('#312E81').font('Helvetica-Bold').fontSize(9);
    doc.text('ITEM', 58, y + 8, { width: 200 });
    doc.text('CATEGORY', 262, y + 8, { width: 65 });
    doc.text('QTY', 332, y + 8, { width: 42, align: 'right' });
    doc.text('UNIT PRICE', 380, y + 8, { width: 78, align: 'right' });
    doc.text('AMOUNT', 462, y + 8, { width: 75, align: 'right' });
    y += 32;

    doc.font('Helvetica').fontSize(9.2);
    for (const item of data.items) {
      if (y > 700) {
        doc.addPage();
        y = 54;
      }

      doc.fillColor('#0F172A').text(item.itemName, 58, y, { width: 200 });
      doc.fillColor('#475569').text(item.category.toUpperCase(), 262, y, { width: 65 });
      doc.fillColor('#0F172A').text(String(item.quantity), 332, y, { width: 42, align: 'right' });
      doc.text(formatMoney(item.unitPrice), 380, y, { width: 78, align: 'right' });
      doc.font('Helvetica-Bold').text(formatMoney(item.lineTotal), 462, y, { width: 75, align: 'right' });
      doc.font('Helvetica');

      y += 24;
      doc
        .moveTo(48, y - 5)
        .lineTo(547, y - 5)
        .strokeColor('#E2E8F0')
        .lineWidth(0.6)
        .stroke();
    }

    // Totals summary box
    y += 14;
    if (y > 660) {
      doc.addPage();
      y = 54;
    }

    const summaryX = 330;
    doc.font('Helvetica').fontSize(9.5).fillColor('#475569');
    doc.text('Subtotal', summaryX, y, { width: 110 });
    doc.fillColor('#0F172A').text(formatMoney(data.subtotal), 440, y, { width: 100, align: 'right' });
    y += 18;

    doc.fillColor('#475569').text('Discount', summaryX, y, { width: 110 });
    doc.fillColor('#0F172A').text(`- ${formatMoney(data.discountAmount)}`, 440, y, { width: 100, align: 'right' });
    y += 18;

    doc.fillColor('#475569').text(`Tax / GST (${data.taxRate}%)`, summaryX, y, { width: 110 });
    doc.fillColor('#0F172A').text(formatMoney(data.taxAmount), 440, y, { width: 100, align: 'right' });
    y += 22;

    doc.rect(summaryX - 8, y - 4, 225, 28).fill('#4F46E5');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10.5);
    doc.text('GRAND TOTAL', summaryX, y + 4, { width: 105 });
    doc.text(formatMoney(data.totalAmount), 435, y + 4, { width: 104, align: 'right' });

    // Terms & Conditions
    if (data.terms) {
      y += 52;
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10).text('TERMS & CONDITIONS', 48, y);
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(9)
        .text(data.terms, 48, y + 15, { width: 499, lineGap: 3 });
    }

    // Footer
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Generated electronically by IQ POS Sales CRM. Prices are valid until the expiration date listed above.',
        48,
        doc.page.height - 42,
        { width: 499, align: 'center' },
      );

    doc.end();
  });
}
