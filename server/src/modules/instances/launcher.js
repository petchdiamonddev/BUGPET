import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import { instanceUrl } from '../../utils/format.js';
import { serverError } from '../../utils/errors.js';
import { logger } from '../../config/logger.js';

const run = promisify(execFile);
const docker = (args, timeout = 30_000) => run('docker', args, { timeout, maxBuffer: 1024 * 1024 });

// dev: ไม่สร้างคอนเทนเนอร์จริง ใช้ตอนพัฒนา/เดโม (INSTANCE_DRIVER=dev คือค่าเริ่มต้น)
const devDriver = {
  name: 'dev',
  async start({ subdomain }) {
    return { containerId: null, url: instanceUrl(subdomain) };
  },
  async stop() {},
  async isAlive() {
    return true;
  },
  async cleanupOrphans() {
    return 0;
  },
};

// ชื่อทรัพยากรของอินสแตนซ์หนึ่งชุด: เครือข่ายส่วนตัว + ฐานข้อมูล + แอปของด่าน
const names = (sub) => ({
  net: `bugpet-net-${sub}`,
  app: `bugpet-lab-${sub}`,
  db: `bugpet-db-${sub}`,
});

const DB_IMAGE = process.env.LAB_DB_IMAGE || 'postgres:16-alpine';
const proxyContainer = () => process.env.TRAEFIK_CONTAINER || '';

const waitHealthy = async (container, seconds = 60) => {
  for (let i = 0; i < seconds; i++) {
    try {
      const { stdout } = await docker(['inspect', '-f', '{{.State.Health.Status}}', container], 10_000);
      if (stdout.trim() === 'healthy') return;
    } catch {
      // ยังไม่พร้อม
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('ฐานข้อมูลของด่านไม่พร้อมใช้งานภายในเวลาที่กำหนด');
};

const removeAll = async (sub) => {
  const n = names(sub);
  if (proxyContainer()) await docker(['network', 'disconnect', '-f', n.net, proxyContainer()]).catch(() => {});
  await docker(['rm', '-f', n.app, n.db], 60_000).catch(() => {});
  await docker(['network', 'rm', n.net]).catch(() => {});
};

/**
 * docker: แต่ละอินสแตนซ์ได้เครือข่าย --internal ของตัวเอง (ออกอินเทอร์เน็ตและคุยกับด่านอื่นไม่ได้)
 * ประกอบด้วยฐานข้อมูล Postgres เฉพาะอินสแตนซ์ + แอปของด่าน แล้วให้ reverse proxy (Traefik) เข้ามาต่อเครือข่ายนั้น
 * เพื่อส่งทราฟฟิกของ <subdomain>.<BASE_LAB_DOMAIN> เข้ามา ต้องมี docker CLI และเข้าถึง Docker ผ่าน DOCKER_HOST
 * (ใน compose ผ่าน docker-socket-proxy ที่เปิดเฉพาะ endpoint ที่จำเป็น)
 */
const dockerDriver = {
  name: 'docker',
  async start({ subdomain, image, env, memoryMb = 512 }) {
    const n = names(subdomain);
    const port = process.env.INSTANCE_CONTAINER_PORT || '3001';
    const base = process.env.BASE_LAB_DOMAIN || '127.0.0.1.nip.io';
    const dbPass = crypto.randomBytes(16).toString('hex');
    const common = ['--label', 'bugpet=1', '--label', `bugpet.sub=${subdomain}`];

    try {
      await docker(['network', 'create', '--internal', ...common, n.net]);

      await docker([
        'run', '-d', '--name', n.db, '--network', n.net, ...common,
        '--memory', '256m', '--cpus', '0.5', '--pids-limit', '100',
        '--tmpfs', '/var/lib/postgresql/data:rw,size=128m',
        '--health-cmd', 'pg_isready -U lab -d lab', '--health-interval', '2s', '--health-retries', '30',
        '-e', 'POSTGRES_USER=lab', '-e', `POSTGRES_PASSWORD=${dbPass}`, '-e', 'POSTGRES_DB=lab',
        DB_IMAGE,
      ], 120_000);
      await waitHealthy(n.db);

      const labEnv = {
        ...env,
        PORT: port,
        PROD_DB_USERNAME: 'lab',
        PROD_DB_PASSWORD: dbPass,
        PROD_DB_NAME: 'lab',
        PROD_DB_HOSTNAME: n.db,
        PROD_DB_DIALECT: 'postgres',
        DATABASE_URL: `postgresql://lab:${dbPass}@${n.db}:5432/lab`,
        SESSION_SECRET: crypto.randomBytes(24).toString('hex'),
      };
      const args = [
        'run', '-d', '--name', n.app, '--network', n.net, ...common,
        '--restart', 'on-failure:5',
        '--memory', `${memoryMb}m`, '--cpus', '1', '--pids-limit', '200',
        '--read-only', '--tmpfs', '/tmp:rw,size=64m',
        '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
        '--label', 'traefik.enable=true',
        '--label', `traefik.docker.network=${n.net}`,
        '--label', `traefik.http.routers.${subdomain}.rule=Host(\`${subdomain}.${base}\`)`,
        '--label', `traefik.http.routers.${subdomain}.entrypoints=web`,
        '--label', `traefik.http.services.${subdomain}.loadbalancer.server.port=${port}`,
      ];
      for (const [k, v] of Object.entries(labEnv)) args.push('-e', `${k}=${v}`);
      args.push(image);
      const { stdout } = await docker(args, 120_000);
      const containerId = stdout.trim();

      if (proxyContainer()) await docker(['network', 'connect', n.net, proxyContainer()]);
      return { containerId, url: instanceUrl(subdomain) };
    } catch (err) {
      await removeAll(subdomain);
      logger.error({ msg: 'Start lab container failed', subdomain, error: String(err.stderr || err.message).slice(0, 300) });
      throw serverError(`เริ่มด่านไม่สำเร็จ: ${String(err.stderr || err.message).slice(0, 200)}`, 'INSTANCE_START_FAILED');
    }
  },
  async stop({ subdomain }) {
    if (subdomain) await removeAll(subdomain);
  },
  async isAlive({ subdomain }) {
    if (!subdomain) return false;
    try {
      const { stdout } = await docker(['inspect', '-f', '{{.State.Running}}', names(subdomain).app], 10_000);
      return stdout.trim() === 'true';
    } catch {
      return false;
    }
  },
  // ลบคอนเทนเนอร์/เครือข่ายที่ค้างอยู่แต่ไม่มีอินสแตนซ์ที่ใช้งานในฐานข้อมูลแล้ว (เช่น เซิร์ฟเวอร์ล่มกลางทาง)
  async cleanupOrphans(activeSubdomains) {
    const subs = new Set();
    const fmt = '{{.Label "bugpet.sub"}}';
    for (const args of [
      ['ps', '-a', '--filter', 'label=bugpet=1', '--format', fmt],
      ['network', 'ls', '--filter', 'label=bugpet=1', '--format', fmt],
    ]) {
      const { stdout } = await docker(args).catch(() => ({ stdout: '' }));
      for (const line of stdout.split('\n')) if (line.trim()) subs.add(line.trim());
    }
    let removed = 0;
    for (const sub of subs) {
      if (activeSubdomains.has(sub)) continue;
      await removeAll(sub);
      removed++;
    }
    if (removed) logger.info({ msg: 'Removed orphan lab resources', removed });
    return removed;
  },
};

export const getLauncher = () => (process.env.INSTANCE_DRIVER === 'docker' ? dockerDriver : devDriver);
// 96 บิต: ชื่อโฮสต์ของด่านต้องเดาไม่ได้ เพราะ Traefik ต่ออยู่กับเครือข่ายของทุกด่าน
export const randomId = () => crypto.randomBytes(12).toString('hex');
