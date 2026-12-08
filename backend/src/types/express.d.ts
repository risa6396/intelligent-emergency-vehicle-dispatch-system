import 'express';

declare module 'express-serve-static-core' {
  interface Request {
    user?: { id: string; role: 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'VIEWER'; name: string; email: string };
  }
}
