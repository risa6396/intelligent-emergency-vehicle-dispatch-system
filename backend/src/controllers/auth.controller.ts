import { asyncHandler, ok } from '../middleware/errorHandler';
import { authService } from '../services/auth.service';
import { actorOf } from './helpers';

export const authController = {
  login: asyncHandler(async (req, res) => ok(res, await authService.login(req.body.email, req.body.password))),
  register: asyncHandler(async (req, res) => ok(res, await authService.register(req.body, actorOf(req)), 201)),
  logout: asyncHandler(async (req, res) => {
    await authService.logout(actorOf(req));
    ok(res, { loggedOut: true });
  }),
  me: asyncHandler(async (req, res) => ok(res, await authService.me(req.user!.id))),
};
