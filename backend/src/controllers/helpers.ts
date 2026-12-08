import { Request } from 'express';
import { Actor } from '../services/audit.service';

export const actorOf = (req: Request): Actor => ({ id: req.user!.id, name: req.user!.name });
