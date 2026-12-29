import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../app.js';
import {
  buildQuotationPdfBuffer,
  computeQuotationTotals,
} from '../services/quotationPdfService.js';
import { buildCsv, escapeCsvCell } from '../utils/csv.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { buildScopeClause } from '../utils/scopeHelper.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../utils/tokens.js';

describe('Security, Utilities & HTTP Contract Tests (No DB Required)', () => {
  describe('JWT Tokens & Hashing', () => {
    it('signs and verifies access tokens with roleSlug and tokenVersion', () => {
      const token = signAccessToken({
        userId: 42,
        roleSlug: 'sales_exec',
        tokenVersion: 3,
      });
      const decoded = verifyAccessToken(token);
      expect(decoded.sub).toBe('42');
      expect(decoded.roleSlug).toBe('sales_exec');
      expect(decoded.tokenVersion).toBe(3);
      expect(decoded.type).toBe('access');
    });

    it('signs and verifies refresh tokens and hashes deterministically', () => {
      const refresh = signRefreshToken(7);
      const decoded = verifyRefreshToken(refresh.token);
      expect(decoded.sub).toBe('7');
      expect(decoded.type).toBe('refresh');
      expect(refresh.tokenHash).toBe(hashToken(refresh.token));
      expect(refresh.tokenHash).toHaveLength(64);
    });

    it('hashes and verifies passwords via bcrypt', async () => {
      const hash = await hashPassword('StrongPass!2026');
      expect(hash).not.toBe('StrongPass!2026');
      expect(await verifyPassword('StrongPass!2026', hash)).toBe(true);
      expect(await verifyPassword('WrongPass', hash)).toBe(false);
    });
  });

  describe('Data Scope SQL Clause Builder', () => {
    it('returns unrestricted clause for all scope', () => {
      const clause = buildScopeClause(
        { scope: 'all', userId: 1, teamUserIds: [] },
        ['l.assigned_to', 'l.created_by'],
      );
      expect(clause.sql).toBe('1 = 1');
      expect(clause.params).toEqual([]);
    });

    it('parameterizes team scope with expanded placeholders', () => {
      const clause = buildScopeClause(
        { scope: 'team', userId: 2, teamUserIds: [2, 3, 4] },
        ['l.assigned_to', 'l.created_by'],
      );
      expect(clause.sql).toBe(
        '(l.assigned_to IN (?, ?, ?) OR l.created_by IN (?, ?, ?))',
      );
      expect(clause.params).toEqual([2, 3, 4, 2, 3, 4]);
    });

    it('parameterizes own scope strictly to current user', () => {
      const clause = buildScopeClause(
        { scope: 'own', userId: 9, teamUserIds: [9] },
        ['l.assigned_to', 'l.created_by'],
      );
      expect(clause.sql).toBe('(l.assigned_to = ? OR l.created_by = ?)');
      expect(clause.params).toEqual([9, 9]);
    });
  });

  describe('Quotation Calculations & PDFKit', () => {
    it('computes authoritative multi-line subtotal, discount, tax, and total', () => {
      const res = computeQuotationTotals(
        [
          { itemName: 'IQ POS Cloud License', category: 'software', quantity: 3, unitPrice: 18000 },
          { itemName: 'Touch POS Terminal', category: 'hardware', quantity: 3, unitPrice: 21000 },
          { itemName: 'Setup & Training', category: 'setup', quantity: 1, unitPrice: 11000 },
        ],
        5000,
        18,
      );
      expect(res.subtotal).toBe(128000);
      expect(res.discountAmount).toBe(5000);
      expect(res.taxAmount).toBe(22140);
      expect(res.totalAmount).toBe(145140);
    });

    it('rejects discount greater than subtotal with 400 AppError', () => {
      expect(() =>
        computeQuotationTotals(
          [{ itemName: 'Item', category: 'other', quantity: 1, unitPrice: 500 }],
          600,
          18,
        ),
      ).toThrow(/Discount amount/);
    });

    it('generates a valid PDF binary buffer with %PDF- header and %%EOF trailer', async () => {
      const pdf = await buildQuotationPdfBuffer({
        quoteNumber: 'QT-2026-9999',
        status: 'draft',
        createdAt: '2026-12-28T07:00:00Z',
        validUntil: '2027-01-12',
        clientName: 'Test Store',
        clientContact: 'Owner',
        clientPhone: '+91 90000 00000',
        clientEmail: 'owner@test.example',
        clientCity: 'Bengaluru',
        preparedBy: 'QA Runner',
        subtotal: 10000,
        discountAmount: 0,
        taxRate: 18,
        taxAmount: 1800,
        totalAmount: 11800,
        terms: 'Payment due on delivery.',
        items: [
          { itemName: 'POS License', category: 'software', quantity: 1, unitPrice: 10000, lineTotal: 10000 },
        ],
      });
      expect(pdf.length).toBeGreaterThan(1000);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.subarray(pdf.length - 10).toString('ascii')).toContain('%%EOF');
    });
  });

  describe('CSV Formula Injection Protection', () => {
    it('neutralizes spreadsheet formulas and escapes quotes/commas', () => {
      expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
      expect(escapeCsvCell('+1+1')).toBe("'+1+1");
      expect(escapeCsvCell('@cmd')).toBe("'@cmd");
      const csv = buildCsv(['Name', 'Note'], [['=HYPERLINK("x")', 'Hello, "world"']]);
      expect(csv).toBe(`Name,Note\r\n"'=HYPERLINK(""x"")","Hello, ""world"""`);
    });
  });

  describe('Express 5 Auth & Error Handling Guards', () => {
    it('returns security headers and JSON 404 on unknown routes', async () => {
      const res = await request(app).get('/api/unknown-endpoint');
      expect(res.status).toBe(404);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('rejects malformed JSON bodies cleanly with 400 INVALID_JSON', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{bad json');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INVALID_JSON');
    });

    it('protects every module endpoint with 401 when unauthenticated', async () => {
      const protectedEndpoints: Array<['get' | 'post' | 'patch', string]> = [
        ['get', '/api/auth/me'],
        ['get', '/api/roles'],
        ['get', '/api/permissions/catalog'],
        ['get', '/api/users'],
        ['get', '/api/leads'],
        ['post', '/api/leads/1/convert'],
        ['get', '/api/customers'],
        ['get', '/api/sales-team'],
        ['get', '/api/sales-team/options'],
        ['get', '/api/follow-ups'],
        ['get', '/api/meetings'],
        ['get', '/api/deals'],
        ['get', '/api/quotations'],
        ['get', '/api/quotations/1/pdf'],
        ['get', '/api/dashboard/summary'],
        ['get', '/api/dashboard/charts'],
        ['get', '/api/reports/leads'],
        ['get', '/api/reports/sales'],
        ['get', '/api/reports/bugs'],
        ['get', '/api/reports/export'],
        ['get', '/api/notifications'],
        ['get', '/api/projects'],
        ['post', '/api/projects'],
        ['get', '/api/bugs'],
        ['post', '/api/bugs'],
        ['patch', '/api/bugs/1/status'],
      ];

      for (const [method, url] of protectedEndpoints) {
        const res = await request(app)[method](url);
        expect(res.status, `${method.toUpperCase()} ${url}`).toBe(401);
        expect(res.body.code).toBe('UNAUTHORIZED');
      }
    });
  });
});
