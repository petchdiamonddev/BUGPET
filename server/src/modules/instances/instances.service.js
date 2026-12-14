import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';
import { notFound, conflict, badRequest, AppError } from '../../utils/errors.js';
import { instanceUrl } from '../../utils/format.js';
import { getLauncher, randomId } from './launcher.js';
import { resolveConfig, toLabConfig } from './slots.js';
import { ACTIVE_STATUSES, remainingMs, isExpired, extendedExpiry, newSubdomain } from './instances.rules.js';

const serialize = (i, now = Date.now()) => ({
  id: i.id,
  labId: i.labId,
  labTitle: i.lab?.title,
  status: i.status,
  url: i.status === 'RUNNING' ? instanceUrl(i.subdomain) : null,
  startedAt: i.startedAt,
  expiresAt: i.expiresAt,
  remainingSec: Math.floor(remainingMs(i, now) / 1000),
  error: i.error ?? null,
});

// เลขล็อกของ pg_advisory_xact_lock สำหรับขั้นตอนเริ่มด่าน
const START_LOCK = 7001;

const include = { lab: { select: { title: true, timeoutMin: true } } };

class InstancesService {
  async stopInstance(instance, reason) {
    try {
      await getLauncher().stop(instance);
    } catch (err) {
      logger.error({ msg: 'Stop container failed', id: instance.id, error: err.message });
    }
    await prisma.labInstance.update({
      where: { id: instance.id },
      data: { status: 'STOPPED', stoppedAt: new Date(), stopReason: reason },
    });
  }

  // อินสแตนซ์ที่ยังใช้งานของผู้ใช้ ถ้าหมดเวลาแล้วปิดให้ก่อนแล้วถือว่าไม่มี
  async findActive(userId) {
    const instance = await prisma.labInstance.findFirst({
      where: { userId, status: { in: ACTIVE_STATUSES } },
      include,
      orderBy: { startedAt: 'desc' },
    });
    if (instance && isExpired(instance)) {
      await this.stopInstance(instance, 'EXPIRED');
      return null;
    }
    return instance;
  }

  async getMine(user) {
    const instance = await this.findActive(user.id);
    return instance ? serialize(instance) : null;
  }

  async start(user, labId) {
    const lab = await prisma.lab.findUnique({ where: { id: labId } });
    if (!lab || !lab.isActive) throw notFound('ไม่พบโจทย์แล็บนี้ หรือโจทย์ถูกปิดใช้งานอยู่');
    if (!lab.dockerImage) throw badRequest('ด่านนี้ยังไม่ได้ตั้งค่า Docker Image', 'LAB_NOT_RUNNABLE');

    const current = await this.findActive(user.id);
    if (current) {
      if (current.labId === labId) return serialize(current);
      throw conflict('คุณมีอีกด่านที่กำลังรันอยู่ หยุดด่านนั้นก่อนจึงจะเริ่มด่านใหม่ได้', 'OTHER_INSTANCE_RUNNING', {
        instance: serialize(current),
      });
    }

    const config = resolveConfig(lab.slots, lab.config);
    // โหมด docker สุ่ม flag ใหม่ทุกครั้งที่เริ่มด่าน (โหมด dev ใช้ flag ของด่าน)
    const perInstance = process.env.INSTANCE_DRIVER === 'docker';
    const flag = perInstance ? `PETBUG{${crypto.randomBytes(12).toString('hex')}}` : lab.flag;
    const subdomain = newSubdomain(randomId());
    const maxInstances = Number(process.env.MAX_INSTANCES || 20);

    // เช็คโควตา + สร้างแถวภายใต้ advisory lock เดียว กันคำขอที่ยิงพร้อมกันลอดเช็คไปได้
    // (ตัวกันสุดท้ายคือ unique index บางส่วนใน DB: หนึ่งผู้ใช้มีอินสแตนซ์ที่ใช้งานได้ไม่เกินหนึ่งตัว)
    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${START_LOCK})`;
        const running = await tx.labInstance.findFirst({
          where: { userId: user.id, status: { in: ACTIVE_STATUSES }, expiresAt: { gt: new Date() } },
          include,
        });
        if (running) return { existing: running };
        const total = await tx.labInstance.count({ where: { status: { in: ACTIVE_STATUSES } } });
        if (total >= maxInstances) {
          throw new AppError(503, 'CAPACITY_FULL', 'ตอนนี้มีผู้เล่นเปิดด่านเต็มแล้ว กรุณารอสักครู่แล้วลองใหม่');
        }
        return {
          row: await tx.labInstance.create({
            data: {
              userId: user.id,
              labId,
              subdomain,
              flag: perInstance ? flag : null,
              expiresAt: new Date(Date.now() + lab.timeoutMin * 60_000),
            },
            include,
          }),
        };
      });
    } catch (err) {
      if (err?.code === 'P2002') throw conflict('มีด่านที่กำลังเริ่มอยู่แล้ว กรุณารอสักครู่', 'INSTANCE_EXISTS');
      throw err;
    }
    if (created.existing) {
      if (created.existing.labId === labId) return serialize(created.existing);
      throw conflict('คุณมีอีกด่านที่กำลังรันอยู่ หยุดด่านนั้นก่อนจึงจะเริ่มด่านใหม่ได้', 'OTHER_INSTANCE_RUNNING', {
        instance: serialize(created.existing),
      });
    }
    created = created.row;

    try {
      const { containerId } = await getLauncher().start({
        subdomain,
        image: lab.dockerImage,
        memoryMb: 512,
        env: {
          LAB_FLAG: flag,
          LAB_CONFIG: toLabConfig(config),
          JWT_KEY: crypto.randomBytes(32).toString('hex'),
        },
      });
      const running = await prisma.labInstance.update({
        where: { id: created.id },
        data: { status: 'RUNNING', containerId },
        include,
      });
      logger.info({ msg: 'Instance started', userId: user.id, labId, id: created.id });
      return serialize(running);
    } catch (err) {
      await prisma.labInstance.update({
        where: { id: created.id },
        data: { status: 'ERROR', stoppedAt: new Date(), error: String(err.message).slice(0, 300) },
      });
      throw err;
    }
  }

  async stop(user) {
    const instance = await this.findActive(user.id);
    if (!instance) throw notFound('ไม่มีด่านที่กำลังรันอยู่', 'NO_INSTANCE');
    await this.stopInstance(instance, 'USER');
    return { id: instance.id };
  }

  async extend(user) {
    const instance = await this.findActive(user.id);
    if (!instance) throw notFound('ไม่มีด่านที่กำลังรันอยู่', 'NO_INSTANCE');
    const expiresAt = extendedExpiry(instance, instance.lab.timeoutMin);
    if (expiresAt.getTime() <= instance.expiresAt.getTime()) {
      throw conflict('ต่อเวลาได้ถึงขีดจำกัดแล้ว', 'EXTEND_LIMIT');
    }
    const updated = await prisma.labInstance.update({ where: { id: instance.id }, data: { expiresAt }, include });
    return serialize(updated);
  }

  // ปิดอินสแตนซ์ที่ยังรันอยู่ของผู้ใช้หรือของด่าน (เรียกก่อนลบ/แบน/ปิดด่าน ไม่งั้นคอนเทนเนอร์จะค้าง)
  async stopWhere(where, reason) {
    const active = await prisma.labInstance.findMany({ where: { ...where, status: { in: ACTIVE_STATUSES } } });
    for (const instance of active) await this.stopInstance(instance, reason);
    return active.length;
  }

  // เรียกเป็นรอบ ๆ จาก server.js: ปิดอินสแตนซ์ที่หมดเวลา และที่คอนเทนเนอร์ตายไปแล้ว
  async reap() {
    const active = await prisma.labInstance.findMany({ where: { status: { in: ACTIVE_STATUSES } } });
    let stopped = 0;
    for (const instance of active) {
      if (isExpired(instance)) {
        await this.stopInstance(instance, 'EXPIRED');
        stopped++;
      } else if (instance.status === 'RUNNING' && !(await getLauncher().isAlive(instance))) {
        await this.stopInstance(instance, 'CRASHED');
        stopped++;
      }
    }
    return stopped;
  }
}

export const instancesService = new InstancesService();
