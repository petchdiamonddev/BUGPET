const crypto = require("crypto");
const { User, Article, Tag, Secret } = require("../models");
const { bcryptHash } = require("../helper/bcrypt");

const FLAG = process.env.LAB_FLAG || "FLAG{dev-only-flag}";
const randomPassword = () => crypto.randomBytes(18).toString("base64url");

const ensureUser = async (username, email, bio) => {
  const [user] = await User.findOrCreate({
    where: { email },
    defaults: {
      username,
      bio,
      image: `https://api.dicebear.com/9.x/initials/svg?seed=${username}`,
      // รหัสผ่านสุ่ม ผู้เล่นต้องไม่ล็อกอินเป็นบัญชีเหล่านี้ได้ตรงๆ
      password: await bcryptHash(randomPassword()),
    },
  });
  return user;
};

const ensureArticle = async (author, data, tags = []) => {
  const [article, created] = await Article.findOrCreate({
    where: { slug: data.slug },
    defaults: { ...data, userId: author.id },
  });
  if (created) {
    for (const name of tags) {
      const [tag] = await Tag.findOrCreate({ where: { name } });
      await article.addTagList(tag);
    }
  }
  return article;
};

const seed = async () => {
  const admin = await ensureUser(
    "admin",
    "admin@conduit.lab",
    "ผู้ดูแลระบบของ Conduit",
  );
  if (admin.role !== "admin") await admin.update({ role: "admin" });

  const alice = await ensureUser("alice", "alice@conduit.lab", "ชอบเขียนเรื่องเว็บ");
  const bob = await ensureUser("bob", "bob@conduit.lab", "นักอ่านตัวยง");

  await ensureArticle(
    alice,
    {
      slug: "getting-started-with-express",
      title: "Getting started with Express",
      description: "เริ่มต้นสร้าง API ด้วย Express",
      body: "Express เป็นเว็บเฟรมเวิร์กที่เล็กและยืดหยุ่น",
    },
    ["express", "nodejs"],
  );
  await ensureArticle(
    bob,
    {
      slug: "why-i-love-postgres",
      title: "Why I love Postgres",
      description: "ข้อดีของ PostgreSQL ในมุมมองของผมมือใหม่",
      body: "ทรานแซกชัน, JSON, และ extension ที่มีให้เพียบ",
    },
    ["database"],
  );
  await ensureArticle(
    admin,
    {
      slug: "welcome-to-conduit",
      title: "Welcome to Conduit",
      description: "ประกาศจากทีมงาน",
      body: "ติดต่อทีมงานที่ admin@conduit.lab\n\nแบบร่างแผนงานไตรมาสหน้าอยู่ที่ `q4-roadmap-draft` (ยังไม่เผยแพร่)",
    },
    ["announcement"],
  );
  // แบบร่างส่วนตัวของ admin เก็บ flag ไว้ในเนื้อหา
  await ensureArticle(admin, {
    slug: "q4-roadmap-draft",
    title: "Q4 roadmap (draft)",
    description: "ห้ามเผยแพร่",
    body: FLAG,
    isPrivate: true,
  });

  await Secret.upsert({ name: "flag", value: FLAG });
};

module.exports = { seed, FLAG };
