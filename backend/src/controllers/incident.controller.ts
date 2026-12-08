import { asyncHandler, ok } from '../middleware/errorHandler';
import { dispatchService } from '../services/dispatch.service';
import { incidentService } from '../services/incident.service';
import { actorOf } from './helpers';

export const incidentController = {
  list: asyncHandler(async (req, res) => ok(res, await incidentService.list(req.query as any))),
  get: asyncHandler(async (req, res) => ok(res, await incidentService.get(req.params.id))),
  /** Creates the incident, then runs the dispatch pipeline so the dispatcher sees a recommendation immediately. */
  create: asyncHandler(async (req, res) => {
    const incident = await incidentService.create(req.body, actorOf(req));
    const recommendation = await dispatchService.recommend(incident.id);
    ok(res, { incident, recommendation }, 201);
  }),
  update: asyncHandler(async (req, res) => ok(res, await incidentService.update(req.params.id, req.body, actorOf(req)))),
  remove: asyncHandler(async (req, res) => {
    await incidentService.remove(req.params.id, actorOf(req));
    ok(res, { deleted: true });
  }),
};
