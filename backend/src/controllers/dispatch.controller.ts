import { asyncHandler, ok } from '../middleware/errorHandler';
import { dispatchService } from '../services/dispatch.service';
import { routeService } from '../services/route.service';
import { actorOf } from './helpers';

export const dispatchController = {
  recommend: asyncHandler(async (req, res) => ok(res, await dispatchService.recommend(req.body.incidentId))),
  confirm: asyncHandler(async (req, res) => ok(res, await dispatchService.confirm(req.body, actorOf(req)), 201)),
  cancel: asyncHandler(async (req, res) => ok(res, await dispatchService.cancel(req.body.dispatchId, req.body.reason, actorOf(req)))),
  get: asyncHandler(async (req, res) => ok(res, await dispatchService.get(req.params.id))),
  list: asyncHandler(async (req, res) => ok(res, await dispatchService.list(req.query.active === 'true'))),
};

export const routeController = {
  calculate: asyncHandler(async (req, res) => ok(res, await routeService.calculate(req.body.from, req.body.to, req.body.algorithm))),
  alternatives: asyncHandler(async (req, res) => ok(res, await routeService.alternatives(req.body.from, req.body.to))),
};
