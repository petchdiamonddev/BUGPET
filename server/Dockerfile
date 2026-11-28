FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate

ENV NODE_ENV=production
EXPOSE 3000

# apply migration ที่ค้างอยู่ก่อนเริ่มเซิร์ฟเวอร์
CMD ["sh", "-c", "npx prisma migrate deploy && node server.js"]
