import { Router } from 'express';
import { z } from 'zod';
import { adminController, analyticsController, driverController, notificationController, roadController, simulationController } from '../controllers/misc.controller';
import { authController } from '../controllers/auth.controller';
import { dispatchController, routeController } from '../controllers/dispatch.controller';
import { incidentController } from '../controllers/incident.controller';
import { vehicleController } from '../controllers/vehicle.controller';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as v from '../validators';

const api = Router();
const any = authenticate;
const staff = [authenticate, authorize('ADMIN', 'DISPATCHER')];
const admin = [authenticate, authorize('ADMIN')];
const noDriver = [authenticate, authorize('ADMIN', 'DISPATCHER', 'VIEWER')];
const driver = [authenticate, authorize('DRIVER')];

// Auth
api.post('/auth/login', validate({ body: v.loginBody }), authController.login);
api.post('/auth/register', ...admin, validate({ body: v.registerBody }), authController.register);
api.post('/auth/logout', any, authController.logout);
api.get('/auth/me', any, authController.me);

// Incidents
api.get('/incidents', any, validate({ query: v.incidentQuery }), incidentController.list);
api.get('/incidents/:id', any, validate({ params: v.idParams }), incidentController.get);
api.post('/incidents', ...staff, validate({ body: v.createIncidentBody }), incidentController.create);
api.patch('/incidents/:id', ...staff, validate({ params: v.idParams, body: v.updateIncidentBody }), incidentController.update);
api.delete('/incidents/:id', ...admin, validate({ params: v.idParams }), incidentController.remove);

// Vehicles
const vehicleQuery = z.object({ type: v.VehicleType.optional(), status: v.VehicleStatus.optional(), stationId: z.string().optional() });
api.get('/vehicles', any, validate({ query: vehicleQuery }), vehicleController.list);
api.get('/vehicles/:id', any, validate({ params: v.idParams }), vehicleController.get);
api.post('/vehicles', ...admin, validate({ body: v.createVehicleBody }), vehicleController.create);
api.patch('/vehicles/:id', ...admin, validate({ params: v.idParams, body: v.updateVehicleBody }), vehicleController.update);
api.delete('/vehicles/:id', ...admin, validate({ params: v.idParams }), vehicleController.remove);

// Dispatch + routing
api.post('/dispatch/recommend', ...staff, validate({ body: v.recommendBody }), dispatchController.recommend);
api.post('/dispatch/confirm', ...staff, validate({ body: v.confirmBody }), dispatchController.confirm);
api.post('/dispatch/cancel', ...staff, validate({ body: v.cancelBody }), dispatchController.cancel);
api.get('/dispatch', any, dispatchController.list);
api.get('/dispatch/:id', any, validate({ params: v.idParams }), dispatchController.get);
api.post('/routes/calculate', any, validate({ body: v.routeBody }), routeController.calculate);
api.post('/routes/alternatives', any, validate({ body: v.routeBody }), routeController.alternatives);

// Analytics
api.get('/analytics/overview', ...noDriver, validate({ query: v.analyticsQuery }), analyticsController.overview);
api.get('/analytics/incidents', ...noDriver, validate({ query: v.analyticsQuery }), analyticsController.incidents);
api.get('/analytics/response-times', ...noDriver, validate({ query: v.analyticsQuery }), analyticsController.responseTimes);
api.get('/analytics/vehicles', ...noDriver, validate({ query: v.analyticsQuery }), analyticsController.vehicles);

// Roads
api.get('/roads', any, roadController.network);
api.post('/roads/nodes', ...admin, validate({ body: v.createNodeBody }), roadController.createNode);
api.post('/roads', ...admin, validate({ body: v.createSegmentBody }), roadController.createSegment);
api.patch('/roads/:id', ...admin, validate({ params: v.idParams, body: v.updateSegmentBody }), roadController.updateSegment);
api.patch('/roads/:id/status', ...admin, validate({ params: v.idParams, body: v.roadStatusBody }), roadController.setStatus);
api.patch('/roads/:id/traffic', ...admin, validate({ params: v.idParams, body: v.roadTrafficBody }), roadController.setTraffic);

// Users, stations, capabilities, config, audit
api.get('/users', ...admin, adminController.users.list);
api.post('/users', ...admin, validate({ body: v.createUserBody }), adminController.users.create);
api.patch('/users/:id', ...admin, validate({ params: v.idParams, body: v.updateUserBody }), adminController.users.update);
api.delete('/users/:id', ...admin, validate({ params: v.idParams }), adminController.users.remove);
api.get('/stations', any, adminController.stations.list);
api.post('/stations', ...admin, validate({ body: v.stationBody }), adminController.stations.create);
api.patch('/stations/:id', ...admin, validate({ params: v.idParams, body: v.stationBody.partial() }), adminController.stations.update);
api.delete('/stations/:id', ...admin, validate({ params: v.idParams }), adminController.stations.remove);
api.get('/capabilities', any, adminController.capabilities);
api.get('/config', ...staff, adminController.config.get);
api.put('/config', ...admin, validate({ body: v.configBody }), adminController.config.update);
api.get('/audit-logs', ...admin, validate({ query: v.auditQuery }), adminController.audit);

// Notifications
api.get('/notifications', any, notificationController.list);
api.post('/notifications/read-all', any, notificationController.readAll);
api.patch('/notifications/:id/read', any, validate({ params: v.idParams }), notificationController.read);

// Driver portal
api.get('/driver/overview', ...driver, driverController.overview);
api.post('/driver/assignment/:action', ...driver, validate({ params: v.driverActionParams }), driverController.act);
api.post('/driver/delay', ...driver, validate({ body: v.driverDelayBody }), driverController.delay);
api.patch('/driver/status', ...driver, validate({ body: v.driverStatusBody }), driverController.status);
api.post('/driver/location', ...driver, validate({ body: v.locationBody }), driverController.location);

// Simulation + demo
api.get('/simulation/status', ...staff, simulationController.status);
api.post('/simulation/start', ...staff, simulationController.start);
api.post('/simulation/pause', ...staff, simulationController.pause);
api.post('/simulation/reset', ...staff, simulationController.reset);
api.post('/demo/start', ...staff, simulationController.demoStart);
api.post('/demo/stop', ...staff, simulationController.demoStop);

export default api;
