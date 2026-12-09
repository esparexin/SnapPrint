import { FastifyReply, FastifyRequest } from 'fastify';
import { Db } from 'mongodb';
import { PrinterRole } from '@snapprint/contracts';
import { findCustomPaperSizeById } from './repositories/custom-paper-size.repository.js';
import { findStudioPrinterById } from './repositories/printer.repository.js';
import { updateStudioPrinterConfiguration } from './repositories/printer-config.repository.js';

/**
 * Blocks studio-level configuration mutations by non-admin operators once Platform Admin
 * has taken central management of the studio's printer configuration.
 */
export function rejectIfAdminManagedConfig(
  request: FastifyRequest,
  reply: FastifyReply,
  resourceLabel = 'Printer configuration and pricing',
  printer?: { configLock?: { managedByAdmin?: boolean } } | null
): boolean {
  if (
    (request.operator?.studio?.settings.adminManagedConfig === true ||
      printer?.configLock?.managedByAdmin === true) &&
    request.operator?.role !== 'platform_admin'
  ) {
    reply.status(403).send({
      statusCode: 403,
      code: 'ADMIN_MANAGED_CONFIG',
      message: `${resourceLabel} are centrally managed by Platform Admin.`,
    });
    return true;
  }
  return false;
}

export async function ensureCustomPaperSizeMutable(
  db: Db,
  studioId: string,
  sizeId: string,
  request: FastifyRequest,
  reply: FastifyReply
): Promise<boolean> {
  if (rejectIfAdminManagedConfig(request, reply, 'Paper sizes')) return false;
  const existingSize = await findCustomPaperSizeById(db, studioId, sizeId);
  if (!existingSize) {
    reply.status(404).send({
      statusCode: 404,
      code: 'PAPER_SIZE_NOT_FOUND',
      message: 'Custom paper size not found.',
    });
    return false;
  }
  const printer = await findStudioPrinterById(db, studioId, existingSize.printerId);
  if (rejectIfAdminManagedConfig(request, reply, 'Paper sizes', printer)) return false;
  return true;
}

export async function resolveMutablePrinter(
  db: Db,
  studioId: string,
  printerId: string,
  request: FastifyRequest,
  reply: FastifyReply
) {
  if (rejectIfAdminManagedConfig(request, reply)) return null;
  const printer = await findStudioPrinterById(db, studioId, printerId);
  if (!printer) {
    reply.status(404).send({
      statusCode: 404,
      code: 'PRINTER_NOT_FOUND',
      message: 'Printer not found in this studio.',
    });
    return null;
  }
  if (rejectIfAdminManagedConfig(request, reply, 'Printer configuration and pricing', printer)) {
    return null;
  }
  return printer;
}

export async function applyValidatedPrinterRoleUpdate(
  db: Db,
  studioId: string,
  printerId: string,
  role: PrinterRole,
  request: FastifyRequest,
  reply: FastifyReply
): Promise<{ success: true; printerId: string; role: PrinterRole } | null> {
  const existing = await resolveMutablePrinter(db, studioId, printerId, request, reply);
  if (!existing) return null;
  if (role === 'active_color' && !existing.isColorSupported) {
    reply.status(404).send({
      statusCode: 404,
      code: 'PRINTER_NOT_FOUND',
      message: 'Printer not found in this studio.',
    });
    return null;
  }
  const updated = await updateStudioPrinterConfiguration(db, studioId, printerId, { role });
  return updated ? { success: true, printerId, role: updated.role } : null;
}
