FROM node:22-alpine
# docker CLI ใช้สั่งสร้าง/ลบคอนเทนเนอร์ของด่าน (ต่อผ่าน DOCKER_HOST ไปที่ docker-socket-proxy)
RUN apk add --no-cache docker-cli
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate

ENV NODE_ENV=production
EXPOSE 3000

# ไม่รันเป็น root
USER node

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# apply migration ที่ค้างอยู่ก่อนเริ่มเซิร์ฟเวอร์
CMD ["sh", "-c", "npx prisma migrate deploy && node server.js"]
