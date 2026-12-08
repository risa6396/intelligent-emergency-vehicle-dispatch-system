import { asyncHandler, ok } from '../middleware/errorHandler';
import { vehicleService } from '../services/vehicle.service';
import { actorOf } from './helpers';

export const vehicleController = {
  list: asyncHandler(async (req, res) => ok(res, await vehicleService.list(req.query as any))),
  get: asyncHandler(async (req, res) => ok(res, await vehicleService.get(req.params.id))),
  create: asyncHandler(async (req, res) => ok(res, await vehicleService.create(req.body, actorOf(req)), 201)),
  update: asyncHandler(async (req, res) => ok(res, await vehicleService.update(req.params.id, req.body, actorOf(req)))),
  remove: asyncHandler(async (req, res) => {
    await vehicleService.remove(req.params.id, actorOf(req));
    ok(res, { deleted: true });
  }),
};
