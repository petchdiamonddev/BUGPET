FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm install --workspaces
COPY . .
RUN npm run build -w frontend && npm run build -w backend

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY backend/package.json backend/
RUN npm install --omit=dev -w backend && npm cache clean --force
COPY backend/lab.manifest.json backend/
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist frontend/dist
USER node
WORKDIR /app/backend
EXPOSE 3001
CMD ["node", "dist/index.js"]
