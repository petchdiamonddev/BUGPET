import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import { instanceUrl } from '../../utils/format.js';
import { serverError } from '../../utils/errors.js';

const run = promisify(execFile);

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
};

// docker: เรียก docker CLI ด้วย execFile (ไม่ผ่าน shell) แล้วเปิดพอร์ตบน 127.0.0.1 ให้ reverse proxy ต่อ
// ยังไม่เคยรันกับ Docker จริง ต้องทดสอบบนเครื่องที่มี Docker ก่อนใช้งาน
const dockerDriver = {
  name: 'docker',
  async start({ subdomain, image, env, memoryMb = 512 }) {
    const name = `bugpet-${subdomain}`;
    const port = process.env.INSTANCE_CONTAINER_PORT || '3001';
    const args = [
      'run', '-d', '--name', name,
      '--memory', `${memoryMb}m`, '--cpus', '1', '--pids-limit', '200',
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
      '-p', `127.0.0.1::${port}`,
      '--label', 'bugpet=1',
    ];
    for (const [k, v] of Object.entries(env)) args.push('-e', `${k}=${v}`);
    args.push(image);

    try {
      const { stdout } = await run('docker', args, { timeout: 60_000 });
      const containerId = stdout.trim();
      const { stdout: mapping } = await run('docker', ['port', containerId, `${port}/tcp`], { timeout: 10_000 });
      const hostPort = mapping.trim().split(':').pop();
      return { containerId, url: instanceUrl(subdomain), hostPort };
    } catch (err) {
      await run('docker', ['rm', '-f', name]).catch(() => {});
      throw serverError(`เริ่มคอนเทนเนอร์ไม่สำเร็จ: ${String(err.stderr || err.message).slice(0, 200)}`, 'INSTANCE_START_FAILED');
    }
  },
  async stop({ containerId }) {
    if (containerId) await run('docker', ['rm', '-f', containerId], { timeout: 30_000 }).catch(() => {});
  },
  async isAlive({ containerId }) {
    if (!containerId) return false;
    try {
      const { stdout } = await run('docker', ['inspect', '-f', '{{.State.Running}}', containerId], { timeout: 10_000 });
      return stdout.trim() === 'true';
    } catch {
      return false;
    }
  },
};

export const getLauncher = () => (process.env.INSTANCE_DRIVER === 'docker' ? dockerDriver : devDriver);
export const randomId = () => crypto.randomBytes(3).toString('hex');
