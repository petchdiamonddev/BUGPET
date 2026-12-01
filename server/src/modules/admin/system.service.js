import os from 'node:os';
import { prisma } from '../../config/prisma.js';
import { getLauncher } from '../instances/launcher.js';

export const getSystemStatus = async () => {
  let db = { ok: true, latencyMs: null };
  const t0 = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    db.latencyMs = Date.now() - t0;
  } catch {
    db = { ok: false, latencyMs: null };
  }

  const byStatus = { STARTING: 0, RUNNING: 0, STOPPED: 0, ERROR: 0 };
  if (db.ok) {
    const groups = await prisma.labInstance.groupBy({ by: ['status'], _count: { _all: true } });
    for (const g of groups) byStatus[g.status] = g._count._all;
  }

  const mem = process.memoryUsage();
  return {
    api: { uptimeSec: Math.round(process.uptime()), node: process.version, env: process.env.NODE_ENV || 'development' },
    db,
    instances: { driver: getLauncher().name, ...byStatus },
    memory: { rssMb: Math.round(mem.rss / 1048576), heapUsedMb: Math.round(mem.heapUsed / 1048576) },
    host: { load1m: Number(os.loadavg()[0].toFixed(2)), cpus: os.cpus().length },
  };
};
