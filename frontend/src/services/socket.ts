import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function connectSocket(token: string): Socket {
  socket?.disconnect();
  socket = io(import.meta.env.VITE_SOCKET_URL ?? window.location.origin, { auth: { token }, transports: ['websocket', 'polling'] });
  return socket;
}
export const getSocket = () => socket;
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
