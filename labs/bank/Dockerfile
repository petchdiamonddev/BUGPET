FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm install --omit=dev && npm cache clean --force
COPY lab.manifest.json ./
COPY src src
COPY public public
USER node
EXPOSE 3001
CMD ["node", "src/index.js"]
