jest.mock('@prisma/client', () => ({
  PrismaClient: class {},
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));

import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app';

const token = (role: string) => jwt.sign({ sub: 'u1', role, name: 'T', email: 't@t.io' }, process.env.JWT_SECRET!, { expiresIn: '1h' });

/** These tests exercise authentication, authorization and validation, which reject before any database access. */
describe('API guards', () => {
  it('health check', async () => {
    expect((await request(app).get('/health')).body.status).toBe('ok');
  });

  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/incidents');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, error: { code: 'UNAUTHENTICATED', message: expect.any(String) } });
  });

  it('rejects malformed tokens', async () => {
    expect((await request(app).get('/api/vehicles').set('Authorization', 'Bearer nope')).status).toBe(401);
  });

  it('validates login input', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces roles: viewers cannot create incidents', async () => {
    const res = await request(app).post('/api/incidents').set('Authorization', `Bearer ${token('VIEWER')}`).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('enforces roles: dispatchers cannot manage users', async () => {
    expect((await request(app).get('/api/users').set('Authorization', `Bearer ${token('DISPATCHER')}`)).status).toBe(403);
  });

  it('validates coordinates on incident creation', async () => {
    const res = await request(app).post('/api/incidents').set('Authorization', `Bearer ${token('DISPATCHER')}`)
      .send({ type: 'CARDIAC', description: 'test', lat: 200, lon: 77 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('lat');
  });

  it('validates vehicle status values', async () => {
    const res = await request(app).get('/api/vehicles?status=FLYING').set('Authorization', `Bearer ${token('ADMIN')}`);
    expect(res.status).toBe(400);
  });

  it('returns a consistent 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nothing');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
