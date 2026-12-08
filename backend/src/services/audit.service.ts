import { prisma } from '../config/prisma';

export interface Actor {
  id: string | null;
  name: string;
}
export const SYSTEM_ACTOR: Actor = { id: null, name: 'System' };

export const auditService = {
  async log(actor: Actor, action: string, entity: string, entityId: string, oldValue?: unknown, newValue?: unknown) {
    await prisma.auditLog.create({
      data: {
        userId: actor.id,
        userName: actor.name,
        action,
        entity,
        entityId,
        oldValue: (oldValue ?? undefined) as any,
        newValue: (newValue ?? undefined) as any,
      },
    });
  },
};
