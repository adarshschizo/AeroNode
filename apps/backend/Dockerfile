FROM node:20-alpine AS build
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/tsconfig.json ./apps/backend/
COPY apps/backend/src ./apps/backend/src

RUN npm ci
RUN npm run build:backend

FROM node:20-alpine AS runtime
WORKDIR /workspace
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
COPY --from=build /workspace/apps/backend/dist ./apps/backend/dist
COPY ops/schema.sql ./ops/schema.sql

RUN npm ci --omit=dev --workspace apps/backend

WORKDIR /workspace/apps/backend
EXPOSE 8080

CMD ["node", "dist/index.js"]
