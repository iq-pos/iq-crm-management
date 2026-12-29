import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';

export interface AttachmentRow extends RowDataPacket {
  id: number;
  quotation_id: number;
  stored_name: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  created_at: Date | string;
}

export async function listQuotationAttachments(quotationId: number) {
  const [rows] = await pool.query<AttachmentRow[]>(
    `SELECT a.id, a.quotation_id, a.stored_name, a.original_name,
            a.mime_type, a.size_bytes, a.uploaded_by,
            u.full_name AS uploaded_by_name, a.created_at
     FROM quotation_attachments a
     LEFT JOIN users u ON u.id = a.uploaded_by
     WHERE a.quotation_id = ?
     ORDER BY a.id DESC`,
    [quotationId],
  );
  return rows;
}

export async function findQuotationAttachment(
  quotationId: number,
  attachmentId: number,
): Promise<AttachmentRow | null> {
  const [rows] = await pool.query<AttachmentRow[]>(
    `SELECT a.id, a.quotation_id, a.stored_name, a.original_name,
            a.mime_type, a.size_bytes, a.uploaded_by,
            u.full_name AS uploaded_by_name, a.created_at
     FROM quotation_attachments a
     LEFT JOIN users u ON u.id = a.uploaded_by
     WHERE a.id = ? AND a.quotation_id = ?
     LIMIT 1`,
    [attachmentId, quotationId],
  );
  return rows[0] ?? null;
}

export async function insertQuotationAttachment(data: {
  quotationId: number;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: number;
}): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `INSERT INTO quotation_attachments (quotation_id, stored_name, original_name, mime_type, size_bytes, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      data.quotationId,
      data.storedName,
      data.originalName,
      data.mimeType,
      data.sizeBytes,
      data.uploadedBy,
    ],
  );
  return Number(res.insertId);
}

export async function deleteQuotationAttachment(
  quotationId: number,
  attachmentId: number,
): Promise<void> {
  await pool.query(
    'DELETE FROM quotation_attachments WHERE id = ? AND quotation_id = ?',
    [attachmentId, quotationId],
  );
}
