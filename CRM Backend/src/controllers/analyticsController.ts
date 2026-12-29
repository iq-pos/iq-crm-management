import type { Request, Response } from 'express';
import { getValidated } from '../middleware/validateMiddleware.js';
import {
  getBugsReportRows,
  getDashboardChartsData,
  getDashboardSummaryData,
  getLeadsReportRows,
  getSalesReportRows,
  type DashboardRange,
} from '../repositories/analyticsRepository.js';
import { buildExcelReportBuffer } from '../services/excelReportService.js';
import { buildCsv } from '../utils/csv.js';

export async function dashboardSummaryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<never, { range: DashboardRange }>(res);
  const data = await getDashboardSummaryData(
    query?.range ?? '6m',
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data });
}

export async function dashboardChartsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<never, { range: DashboardRange }>(res);
  const data = await getDashboardChartsData(
    query?.range ?? '6m',
    req.projectContext,
    req.dataScopeFilter,
  );
  res.json({ status: 'ok', data });
}

export async function leadsReportHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    { from?: string; to?: string; status?: string; storeType?: string }
  >(res);

  const items = await getLeadsReportRows(
    query ?? {},
    req.projectContext,
    req.dataScopeFilter,
  );
  const totalValue = items.reduce((sum, l) => sum + l.estimatedValue, 0);
  const wonCount = items.filter((l) => l.status === 'won').length;

  res.json({
    status: 'ok',
    data: {
      summary: {
        totalRecords: items.length,
        wonCount,
        totalEstimatedValue: totalValue,
      },
      items,
    },
  });
}

export async function salesReportHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    { from?: string; to?: string; stage?: string }
  >(res);

  const items = await getSalesReportRows(
    query ?? {},
    req.projectContext,
    req.dataScopeFilter,
  );
  const totalValue = items.reduce((sum, d) => sum + d.value, 0);
  const wonValue = items
    .filter((d) => d.stage === 'closed_won')
    .reduce((sum, d) => sum + d.value, 0);

  res.json({
    status: 'ok',
    data: {
      summary: {
        totalDeals: items.length,
        totalPipelineValue: totalValue,
        wonRevenue: wonValue,
      },
      items,
    },
  });
}

export async function bugsReportHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    { from?: string; to?: string; status?: string; severity?: string; priority?: string }
  >(res);

  const items = await getBugsReportRows(
    query ?? {},
    req.projectContext,
    req.dataScopeFilter,
  );
  const openCount = items.filter((b) =>
    ['open', 'in_progress', 'in_review', 'reopened'].includes(b.status),
  ).length;
  const criticalCount = items.filter((b) => b.severity === 'critical').length;

  res.json({
    status: 'ok',
    data: {
      summary: {
        totalBugs: items.length,
        openCount,
        criticalCount,
      },
      items,
    },
  });
}

export async function exportReportCsvHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<
    never,
    {
      type: 'leads' | 'sales' | 'bugs';
      format?: 'csv' | 'xlsx';
      from?: string;
      to?: string;
      status?: string;
      storeType?: string;
      stage?: string;
      severity?: string;
      priority?: string;
    }
  >(res);

  const type = query?.type ?? 'leads';
  const format = query?.format ?? 'csv';

  if (type === 'bugs') {
    const items = await getBugsReportRows(
      query ?? {},
      req.projectContext,
      req.dataScopeFilter,
    );
    if (format === 'xlsx') {
      const buffer = await buildExcelReportBuffer({
        sheetName: 'Bugs Report',
        columns: [
          { header: 'Bug Code', key: 'bugCode', width: 16 },
          { header: 'Project', key: 'projectCode', width: 12 },
          { header: 'Title', key: 'title', width: 38 },
          { header: 'Severity', key: 'severity', width: 12 },
          { header: 'Priority', key: 'priority', width: 12 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Environment', key: 'environment', width: 14 },
          { header: 'Module Area', key: 'moduleArea', width: 18 },
          { header: 'Reporter', key: 'reportedByName', width: 20 },
          { header: 'Assignee', key: 'assignedToName', width: 20 },
          { header: 'Created At', key: 'createdAt', width: 14 },
        ],
        rows: items.map((b) => ({
          bugCode: b.bugCode,
          projectCode: b.projectCode,
          title: b.title,
          severity: b.severity,
          priority: b.priority,
          status: b.status,
          environment: b.environment,
          moduleArea: b.moduleArea ?? '',
          reportedByName: b.reportedByName ?? '',
          assignedToName: b.assignedToName ?? '',
          createdAt: b.createdAt.slice(0, 10),
        })),
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="crm-bugs-report.xlsx"');
      res.send(buffer);
      return;
    }

    const csv = buildCsv(
      ['Bug Code', 'Project', 'Title', 'Severity', 'Priority', 'Status', 'Environment', 'Module', 'Reporter', 'Assignee', 'Created At'],
      items.map((b) => [
        b.bugCode,
        b.projectCode,
        b.title,
        b.severity,
        b.priority,
        b.status,
        b.environment,
        b.moduleArea ?? '',
        b.reportedByName ?? '',
        b.assignedToName ?? '',
        b.createdAt.slice(0, 10),
      ]),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="crm-bugs-report.csv"');
    res.send(csv);
    return;
  }

  if (type === 'sales') {
    const items = await getSalesReportRows(
      query ?? {},
      req.projectContext,
      req.dataScopeFilter,
    );
    if (format === 'xlsx') {
      const buffer = await buildExcelReportBuffer({
        sheetName: 'Sales Report',
        columns: [
          { header: 'ID', key: 'id', width: 10 },
          { header: 'Project', key: 'projectCode', width: 12 },
          { header: 'Title', key: 'title', width: 32 },
          { header: 'Account', key: 'accountName', width: 28 },
          { header: 'Stage', key: 'stage', width: 18 },
          { header: 'Value (INR)', key: 'value', width: 16, numFmt: '#,##0.00' },
          { header: 'Expected Close', key: 'expectedCloseDate', width: 16 },
          { header: 'Owner', key: 'assignedToName', width: 22 },
          { header: 'Created At', key: 'createdAt', width: 14 },
        ],
        rows: items.map((d) => ({
          id: d.id,
          projectCode: d.projectCode ?? '',
          title: d.title,
          accountName: d.accountName ?? '',
          stage: d.stage,
          value: d.value,
          expectedCloseDate: d.expectedCloseDate ?? '',
          assignedToName: d.assignedToName ?? '',
          createdAt: d.createdAt.slice(0, 10),
        })),
      });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="iq-pos-sales-report.xlsx"');
      res.send(buffer);
      return;
    }

    const csv = buildCsv(
      ['ID', 'Project', 'Title', 'Account', 'Stage', 'Value', 'Expected Close', 'Owner', 'Created At'],
      items.map((d) => [
        d.id,
        d.projectCode ?? '',
        d.title,
        d.accountName ?? '',
        d.stage,
        d.value,
        d.expectedCloseDate ?? '',
        d.assignedToName ?? '',
        d.createdAt.slice(0, 10),
      ]),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="iq-pos-sales-report.csv"');
    res.send(csv);
    return;
  }

  const items = await getLeadsReportRows(
    query ?? {},
    req.projectContext,
    req.dataScopeFilter,
  );
  if (format === 'xlsx') {
    const buffer = await buildExcelReportBuffer({
      sheetName: 'Leads Report',
      columns: [
        { header: 'ID', key: 'id', width: 10 },
        { header: 'Project', key: 'projectCode', width: 12 },
        { header: 'Business', key: 'businessName', width: 28 },
        { header: 'Store Type', key: 'storeType', width: 16 },
        { header: 'Contact', key: 'contactName', width: 22 },
        { header: 'Phone', key: 'phone', width: 18 },
        { header: 'City', key: 'city', width: 16 },
        { header: 'Source', key: 'source', width: 14 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Priority', key: 'priority', width: 12 },
        { header: 'Est. Value (INR)', key: 'estimatedValue', width: 16, numFmt: '#,##0.00' },
        { header: 'Assigned Rep', key: 'assignedToName', width: 22 },
        { header: 'Created At', key: 'createdAt', width: 14 },
      ],
      rows: items.map((l) => ({
        id: l.id,
        projectCode: l.projectCode ?? '',
        businessName: l.businessName,
        storeType: l.storeType,
        contactName: l.contactName,
        phone: l.phone,
        city: l.city ?? '',
        source: l.source,
        status: l.status,
        priority: l.priority,
        estimatedValue: l.estimatedValue,
        assignedToName: l.assignedToName ?? '',
        createdAt: l.createdAt.slice(0, 10),
      })),
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="iq-pos-leads-report.xlsx"');
    res.send(buffer);
    return;
  }

  const csv = buildCsv(
    ['ID', 'Project', 'Business', 'Store Type', 'Contact', 'Phone', 'City', 'Source', 'Status', 'Priority', 'Est. Value', 'Assigned Rep', 'Created At'],
    items.map((l) => [
      l.id,
      l.projectCode ?? '',
      l.businessName,
      l.storeType,
      l.contactName,
      l.phone,
      l.city ?? '',
      l.source,
      l.status,
      l.priority,
      l.estimatedValue,
      l.assignedToName ?? '',
      l.createdAt.slice(0, 10),
    ]),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="iq-pos-leads-report.csv"');
  res.send(csv);
}
