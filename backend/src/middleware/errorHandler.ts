import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { ZodError } from 'zod';
import { isProd } from '../config/env';
import { AppError } from '../errors/AppError';
import { InvalidTransitionError } from '../algorithms/dispatch/vehicleStateMachine';

function send(res: Response, status: number, code: string, message: string, details?: unknown) {
  res.status(status).json({ success: false, error: { code, message, ...(details ? { details } : {}) } });
}

export function notFoundHandler(req: Request, res: Response) {
  send(res, 404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.originalUrl}`);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError)
    return send(res, 400, 'VALIDATION_ERROR', 'Request validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  if (err instanceof InvalidTransitionError) return send(res, 409, 'INVALID_STATE_TRANSITION', err.message);
  if (err instanceof AppError) return send(res, err.status, err.code, err.message, err.details);
  if (err instanceof TokenExpiredError) return send(res, 401, 'TOKEN_EXPIRED', 'Session expired. Sign in again.');
  if (err instanceof JsonWebTokenError) return send(res, 401, 'UNAUTHENTICATED', 'Invalid token');
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return send(res, 409, 'DUPLICATE', `A record with the same ${String((err.meta as any)?.target ?? 'value')} already exists`);
    if (err.code === 'P2025') return send(res, 404, 'NOT_FOUND', 'Record not found');
    if (err.code === 'P2003') return send(res, 409, 'IN_USE', 'This record is referenced by other data and cannot be changed this way');
    return send(res, 500, 'DATABASE_ERROR', isProd ? 'Database error' : err.message);
  }
  console.error(err);
  send(res, 500, 'INTERNAL_ERROR', isProd ? 'Something went wrong on our side' : String((err as Error)?.stack ?? err));
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res, next).catch(next);

export const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, data });
