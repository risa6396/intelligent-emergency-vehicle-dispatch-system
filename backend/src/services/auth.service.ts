import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { AppError, unauthorized } from '../errors/AppError';
import { signToken } from '../middleware/auth';
import { Actor, auditService } from './audit.service';

const publicUser = (u: { id: string; email: string; name: string; role: string }) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

export const authService = {
  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // Same message for unknown user and wrong password, so accounts cannot be enumerated.
    const valid = user && (await bcrypt.compare(password, user.passwordHash));
    if (!user || !valid) throw unauthorized('Incorrect email or password');
    if (!user.active) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated. Contact an administrator.');
    const token = signToken({ sub: user.id, role: user.role, name: user.name, email: user.email });
    await auditService.log({ id: user.id, name: user.name }, 'User signed in', 'User', user.id);
    return { token, user: publicUser(user) };
  },

  async register(body: { email: string; name: string; password: string; role: any }, actor: Actor) {
    const user = await prisma.user.create({
      data: { email: body.email.toLowerCase(), name: body.name, role: body.role, passwordHash: await bcrypt.hash(body.password, 10) },
    });
    await auditService.log(actor, 'User created', 'User', user.id, null, { email: user.email, role: user.role });
    return publicUser(user);
  },

  async logout(actor: Actor) {
    // Tokens are stateless, so the client discards its token; the sign-out is recorded for the audit trail.
    if (actor.id) await auditService.log(actor, 'User signed out', 'User', actor.id);
  },

  async me(id: string) {
    const u = await prisma.user.findUnique({ where: { id } });
    if (!u || !u.active) throw unauthorized();
    return publicUser(u);
  },
};
