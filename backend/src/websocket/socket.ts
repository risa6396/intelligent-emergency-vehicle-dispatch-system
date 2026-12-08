import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { verifyToken } from '../middleware/auth';
import { EventName } from './events';

let io: Server | null = null;

export function initSocket(server: HttpServer, onDriverLocation: (userId: string, p: any) => Promise<void>): Server {
  io = new Server(server, { cors: { origin: env.CORS_ORIGIN.split(','), credentials: true } });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) return next(new Error('UNAUTHENTICATED'));
      const p = verifyToken(token);
      socket.data.user = { id: p.sub, role: p.role, name: p.name };
      next();
    } catch {
      next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as { id: string; role: string };
    socket.join(`role:${user.role}`);
    socket.join(`user:${user.id}`);
    // Drivers stream their own position; everyone else is read-only on the socket.
    socket.on('vehicle:location', async (payload) => {
      if (user.role !== 'DRIVER') return;
      try {
        await onDriverLocation(user.id, payload);
      } catch (e) {
        socket.emit('error:message', { message: (e as Error).message });
      }
    });
  });
  return io;
}

export function broadcast(event: EventName, payload: unknown): void {
  io?.emit(event, payload);
}

export function emitToUser(userId: string, event: EventName, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}
