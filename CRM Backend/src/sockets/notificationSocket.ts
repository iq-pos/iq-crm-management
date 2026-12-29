import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { findUserWithRoleById } from '../repositories/rbacRepository.js';
import { verifyAccessToken } from '../utils/tokens.js';

let ioInstance: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const rawToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : null;

      if (!rawToken) {
        next(new Error('Authentication token required'));
        return;
      }

      const decoded = verifyAccessToken(rawToken);
      const userId = Number(decoded.sub);
      const user = await findUserWithRoleById(userId);

      if (!user || Number(user.is_active) !== 1) {
        next(new Error('User inactive or not found'));
        return;
      }

      if (Number(user.token_version) !== decoded.tokenVersion) {
        next(new Error('Token version expired'));
        return;
      }

      socket.data.userId = Number(user.id);
      socket.data.roleSlug = user.role_slug;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as number;
    const roleSlug = socket.data.roleSlug as string;

    void socket.join(`user:${userId}`);
    if (roleSlug === 'super_admin') {
      void socket.join('role:super_admin');
    }
  });

  ioInstance = io;
  return io;
}

export function getIO(): Server | null {
  return ioInstance;
}

export function emitPermissionsUpdated(userId: number): void {
  ioInstance?.to(`user:${userId}`).emit('permissions:updated', {
    userId,
    updatedAt: new Date().toISOString(),
  });
}

export function emitProjectsUpdated(userId: number): void {
  ioInstance?.to(`user:${userId}`).emit('projects:updated', {
    userId,
    updatedAt: new Date().toISOString(),
  });
}

export function emitUserDeactivated(userId: number): void {
  ioInstance?.to(`user:${userId}`).emit('user:deactivated', {
    userId,
    reason: 'Your account has been deactivated by an administrator.',
  });
}

export function emitNotification(userId: number, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit('notification:new', payload);
}
