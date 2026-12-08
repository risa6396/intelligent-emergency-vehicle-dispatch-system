import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { forbidden, unauthorized } from '../errors/AppError';

export type Role = 'ADMIN' | 'DISPATCHER' | 'DRIVER' | 'VIEWER';

export interface JwtPayload {
  sub: string;
  role: Role;
  name: string;
  email: string;
}

export function signToken(p: JwtPayload): string {
  return jwt.sign(p, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    const p = verifyToken(header.slice(7));
    req.user = { id: p.sub, role: p.role, name: p.name, email: p.email };
    next();
  } catch {
    next(unauthorized('Session expired or invalid. Sign in again.'));
  }
}

export const authorize =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** Anyone signed in may read; writes need one of the given roles. */
export const writeAccess =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction) =>
    req.method === 'GET' ? next() : authorize(...roles)(req, res, next);
