import { prisma } from '../src/config/prisma.js';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { INITIAL_BADGES } from '../src/modules/badges/badges.service.js';

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Petbug@2026';
if (process.env.NODE_ENV === 'production' && !process.env.SEED_PASSWORD) {
  throw new Error('production ต้องตั้ง SEED_PASSWORD ก่อนรัน seed (ห้ามใช้รหัสผ่านตัวอย่าง)');
}

const demoLabs = [
  {
    title: 'Cafe Club — SQL Injection',
    description:
      'ระบบสมาชิกของร้านกาแฟ Cafe Club มีช่องโหว่ SQL Injection ซ่อนอยู่ในหน้าค้นหาสินค้าและหน้า Login\n\nภารกิจ:\n1. ตรวจสอบ query ที่ระบบส่งไปยังฐานข้อมูล\n2. ทำ Authentication Bypass หรือ UNION Extraction ผ่านจุดที่ไม่มี prepared statement\n3. ดึง Flag ที่จัดเก็บอยู่ฝั่ง server ออกมา',
    difficulty: 'EASY',
    dockerImage: 'bkimminich/juice-shop:latest',
    flag: 'PETBUG{sql_1nj3ct10n_m4st3r_cafe}',
    points: 100,
    timeoutMin: 45,
    tags: ['SQLi', 'Authentication Bypass', 'OWASP Top 10'],
  },
  {
    title: 'FurHire — IDOR & Broken Access Control',
    description:
      'แพลตฟอร์มหางานสำหรับสัตว์เลี้ยง FurHire ใช้ ID แบบเรียงลำดับใน API ทำให้ผู้ใช้สามารถเข้าถึง resume และข้อมูลเงินเดือนของผู้ใช้อื่นได้\n\nภารกิจ:\n1. สังเกต request ที่โหลดโปรไฟล์ของคุณ\n2. ดัดแปลง parameter ที่ระบุ object id\n3. อ่านข้อมูลที่ไม่อยู่ในสิทธิ์ของคุณเพื่อค้นหา Flag',
    difficulty: 'MEDIUM',
    dockerImage: 'nginx:alpine',
    flag: 'PETBUG{1d0r_pr1v1l3g3_3sc4l4t10n_furhire}',
    points: 200,
    timeoutMin: 60,
    tags: ['IDOR', 'Broken Access Control', 'API Security'],
  },
  {
    title: 'Galaxy Dash — Command Injection',
    description:
      'ฟังก์ชันทดสอบการเชื่อมต่อเครือข่ายของ Galaxy Dash Portal ประกอบ shell command จาก input ผู้ใช้โดยตรง ส่งผลให้สามารถทำ Remote Code Execution (RCE) ได้\n\nภารกิจ:\n1. ทดสอบช่องกรอก IP / hostname ในหน้า diagnostics\n2. ใช้ command separator เพื่อเรียกคำสั่งของระบบ\n3. อ่านไฟล์ Flag ในระบบเป้าหมาย',
    difficulty: 'HARD',
    dockerImage: 'nginx:alpine',
    flag: 'PETBUG{rce_r00t_c0mm4nd_3x3cut10n_galaxy}',
    points: 300,
    timeoutMin: 90,
    tags: ['RCE', 'Command Injection', 'Privilege Escalation'],
  },
  {
    title: 'Pixel Mart — Stored XSS',
    description:
      'ระบบรีวิวสินค้าของ Pixel Mart ไม่ได้ encode output เมื่อแสดง comment ผู้ขายสามารถฝัง script ที่ทำงานในเบราว์เซอร์ของผู้ดูแลระบบได้\n\nภารกิจ:\n1. ส่ง payload ที่ถูกเก็บลงฐานข้อมูล\n2. ทำให้บอทผู้ดูแลระบบเรียก endpoint ที่คุณควบคุม\n3. ใช้ข้อมูลจากบอทเพื่อขอ Flag',
    difficulty: 'EASY',
    dockerImage: 'nginx:alpine',
    flag: 'PETBUG{st0r3d_xss_p1x3l_m4rt}',
    points: 100,
    timeoutMin: 45,
    tags: ['XSS', 'OWASP Top 10', 'Client-side'],
  },
  {
    title: 'Vault Notes — JWT Confusion',
    description:
      'Vault Notes ออก JWT ที่ไม่ได้ตรวจสอบ algorithm signature อย่างรัดกุม พร้อมมี claim role ที่ client สามารถเสนอได้เอง\n\nภารกิจ:\n1. ถอดรหัส token ที่ได้รับ\n2. สร้าง token ปลอมที่มีสิทธิ์ admin\n3. เข้าถึงโน้ตส่วนตัวเพื่อดึง Flag',
    difficulty: 'MEDIUM',
    dockerImage: 'nginx:alpine',
    flag: 'PETBUG{jwt_alg_c0nfus10n_v4ult}',
    points: 200,
    timeoutMin: 60,
    tags: ['JWT', 'Broken Authentication', 'Crypto'],
  },
  {
    title: 'Inbox X — XXE File Disclosure',
    description:
      'ระบบ import รายชื่อผู้ติดต่อของ Inbox X รับไฟล์ XML โดยไม่ปิดการ resolve external entity\n\nภารกิจ:\n1. สร้าง payload XML ที่ประกาศ external entity\n2. อ้างอิงไฟล์ภายใน container ของเป้าหมาย\n3. ทำให้ response แสดงเนื้อหาไฟล์ที่ Flag ถูกเก็บไว้',
    difficulty: 'HARD',
    dockerImage: 'nginx:alpine',
    flag: 'PETBUG{xx3_3nt1ty_1nbox_d1scl0sur3}',
    points: 350,
    timeoutMin: 90,
    tags: ['XXE', 'SSRF', 'File Disclosure'],
  },
  // ด่านจริงที่รันเป็นคอนเทนเนอร์ได้ (สร้าง image ด้วย scripts/build-labs.sh) flag สุ่มใหม่ทุกครั้งที่เริ่มด่าน
  {
    title: "PetBank — ธนาคารจำลอง",
    description:
      'ธนาคารจำลอง PetBank มีระบบแลกโค้ดโบนัสเงินฝาก โอนเงิน ดูสลิป และกู้คืนบัญชีด้วย OTP ในด่านนี้มีช่องโหว่ซ่อนอยู่หนึ่งจุด\n\nภารกิจ:\n1. สมัครบัญชีและสำรวจฟังก์ชันของธนาคาร\n2. หาจุดที่ระบบเชื่อข้อมูลหรือจังหวะเวลามากเกินไป\n3. ใช้ช่องโหว่นั้นเพื่ออ่านหรือปลดล็อก Flag',
    difficulty: 'MEDIUM',
    dockerImage: 'petbug/lab-bank:latest',
    points: 200,
    timeoutMin: 60,
    tags: ["Race Condition", "Business Logic", "Web"],
    slots: {"voucher": ["secure", "race_condition"], "statement": ["secure", "idor"], "transfer_csrf": ["secure", "csrf"], "otp": ["secure", "weak_otp"]},
    config: {"voucher": "race_condition"},
    runnable: true,
  },
  {
    title: "Conduit — บล็อกเมืองหลวง SQL Injection",
    description:
      'เว็บบล็อก Conduit มีช่องค้นหาบทความ ในด่านนี้การค้นหามีช่องโหว่ SQL Injection\n\nภารกิจ:\n1. ทดลองใส่ข้อมูลแปลก ๆ ในช่องค้นหา\n2. ตรวจว่าผลลัพธ์เปลี่ยนไปอย่างไร\n3. ดึงข้อมูลลับจากฐานข้อมูลเพื่อหา Flag',
    difficulty: 'EASY',
    dockerImage: 'petbug/lab-conduit:latest',
    points: 100,
    timeoutMin: 45,
    tags: ["SQLi", "OWASP Top 10", "Web"],
    slots: {"search": ["secure", "sqli"], "article_access": ["secure", "idor"], "profile_update": ["secure", "mass_assignment"], "jwt": ["secure", "weak_secret"]},
    config: {"search": "sqli"},
    runnable: true,
  },
  {
    title: "PetShop — ร้านค้าออนไลน์ SQL Injection",
    description:
      'ร้านค้าออนไลน์ PetShop มีหน้าค้นหาสินค้า ในด่านนี้การค้นหามีช่องโหว่ SQL Injection\n\nภารกิจ:\n1. ค้นหาสินค้าและสังเกต request ที่ส่งไป\n2. แทรกคำสั่ง SQL ผ่านช่องค้นหา\n3. ดึงข้อมูลลับของระบบเพื่อหา Flag',
    difficulty: 'EASY',
    dockerImage: 'petbug/lab-ecommerce:latest',
    points: 100,
    timeoutMin: 45,
    tags: ["SQLi", "E-Commerce", "OWASP Top 10"],
    slots: {"product_search": ["secure", "sqli"], "order_access": ["secure", "idor"], "checkout": ["secure", "price_tampering"], "reviews": ["secure", "stored_xss"]},
    config: {"product_search": "sqli"},
    runnable: true,
  },
  {
    title: "Todo Ops — Command Injection",
    description:
      'ระบบจัดการงาน Todo มีเครื่องมือตรวจสอบเครือข่าย (Ping) สำหรับผู้ดูแล ในด่านนี้ฟังก์ชันนี้ประกอบคำสั่งจาก input โดยตรง\n\nภารกิจ:\n1. ทดสอบช่องกรอกโฮสต์ในหน้า diagnostics\n2. ใช้ตัวคั่นคำสั่งเพื่อรันคำสั่งของระบบ\n3. อ่านไฟล์ Flag ในเครื่องเป้าหมาย',
    difficulty: 'HARD',
    dockerImage: 'petbug/lab-todo:latest',
    points: 300,
    timeoutMin: 90,
    tags: ["RCE", "Command Injection", "Web"],
    slots: {"diagnostics": ["secure", "cmd_injection"], "link_preview": ["secure", "ssrf"], "export": ["secure", "path_traversal"], "template": ["secure", "ssti"]},
    config: {"diagnostics": "cmd_injection"},
    runnable: true,
  },
];

async function main() {
  console.log('--- SEEDING DATABASE ---');

  // 1. Seed Badges
  for (const badge of INITIAL_BADGES) {
    await prisma.badge.upsert({
      where: { name: badge.name },
      update: {
        description: badge.description,
        icon: badge.icon,
        condition: badge.condition,
        tier: badge.tier,
        points: badge.points,
      },
      create: badge,
    });
  }
  console.log(`Badges seeded: ${INITIAL_BADGES.length}`);

  // 2. Seed Admin User
  const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, 12);
  await prisma.user.upsert({
    where: { username: 'admin' },
    // รัน seed ซ้ำจะไม่รีเซ็ตรหัสผ่านที่ admin เปลี่ยนไปแล้ว
    update: { role: 'ADMIN' },
    create: {
      username: 'admin',
      email: 'admin@petbug.io',
      password: hashedPassword,
      role: 'ADMIN',
      bio: 'ผู้ดูแลระบบ BUGPET Platform',
    },
  });
  console.log(
    process.env.SEED_PASSWORD
      ? 'Admin user seeded (Username: admin, Password: ตามค่า SEED_PASSWORD)'
      : `Admin user seeded (Username: admin, Password: ${DEMO_PASSWORD})`
  );

  // 3. Seed Labs
  for (const { runnable, ...lab } of demoLabs) {
    const existing = await prisma.lab.findFirst({
      where: { title: lab.title },
    });
    if (runnable) {
      // ด่านจริง: Lab.flag เป็นค่าสุ่มที่ไม่มีใครรู้ (flag ที่ใช้ตรวจจริงสุ่มต่ออินสแตนซ์) ไม่เขียนทับของเดิม
      if (existing) await prisma.lab.update({ where: { id: existing.id }, data: lab });
      else await prisma.lab.create({ data: { ...lab, flag: `PETBUG{${crypto.randomBytes(16).toString('hex')}}` } });
    } else if (existing) {
      // ด่านตัวอย่างที่ยังไม่มี image จริง: ปิดไว้ ไม่งั้นผู้เล่นกดเริ่มแล้วได้หน้า nginx เปล่า
      await prisma.lab.update({ where: { id: existing.id }, data: { ...lab, isActive: false } });
    } else {
      await prisma.lab.create({ data: { ...lab, isActive: false } });
    }
  }
  console.log(`Labs seeded: ${demoLabs.length} (ด่านตัวอย่างที่ยังไม่มี image ถูกปิดไว้)`);

  console.log('--- SEEDING COMPLETED ---');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
