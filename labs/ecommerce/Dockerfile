FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm install --workspaces
COPY . .
RUN npm run build -w client

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
COPY server/package.json server/
RUN npm install --omit=dev -w server && npm cache clean --force
COPY server server
COPY --from=build /app/client/build client/build
USER node
WORKDIR /app/server
EXPOSE 3001
CMD ["node", "index.js"]
