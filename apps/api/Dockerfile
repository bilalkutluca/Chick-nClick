# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
# npm ci needs every workspace manifest that is in the lockfile
COPY apps/web/package.json apps/web/
COPY packages/balance-sim/package.json packages/balance-sim/
# The postinstall script of the root also builds packages/shared and generates the Prisma client
RUN npm ci
RUN npm run build -w @chicken-farm/api
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/dist apps/api/dist
# What `prisma migrate deploy` reads: the config, the schema and the migrations
COPY --from=build /app/apps/api/prisma.config.ts apps/api/
COPY --from=build /app/apps/api/prisma apps/api/prisma
# No update check of the Prisma CLI at every start
ENV CHECKPOINT_DISABLE=1
USER node
WORKDIR /app/apps/api
EXPOSE 3000
# start.js brings the database up to date (prisma migrate deploy, only when this build has a new migration) and
# then starts the server; see src/migrations.ts. node runs as process 1 and handles the stop signal itself.
CMD ["node", "dist/start.js"]
