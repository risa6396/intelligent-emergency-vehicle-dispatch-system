import http from 'http';
import app from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { locationBody } from './validators';
import { loadSpatialIndex } from './services/spatialIndex.service';
import { driverService } from './services/driver.service';
import { initSocket } from './websocket/socket';

async function main() {
  const server = http.createServer(app);
  initSocket(server, async (userId, payload) => {
    await driverService.location(userId, locationBody.parse(payload));
  });
  const n = await loadSpatialIndex();
  server.listen(env.PORT, () => console.log(`IEVDS API on :${env.PORT} (${n} vehicles in KD-Tree)`));

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
