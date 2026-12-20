FROM postgres:17-bookworm AS pgtools
RUN mkdir -p /client && cp /usr/lib/postgresql/17/bin/pg_dump /usr/lib/postgresql/17/bin/pg_restore /client/ && cp -L /usr/lib/x86_64-linux-gnu/libpq.so.5 /client/libpq.so.5

FROM node:24-bookworm-slim AS dependencies
RUN apt-get update && apt-get install -y --no-install-recommends openssl libpq5 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS runtime-dependencies
RUN npm prune --omit=dev --ignore-scripts

FROM dependencies AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_STANDALONE=1
RUN npm run build

FROM node:24-bookworm-slim AS runner
RUN apt-get update && apt-get install -y --no-install-recommends openssl libpq5 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 BACKUP_WORKER_ENABLED=1
COPY --from=pgtools /client/pg_dump /client/pg_restore /usr/local/bin/
COPY --from=pgtools /client/libpq.so.5 /usr/lib/x86_64-linux-gnu/libpq.so.5
RUN mkdir -p /app/.local/backups /app/.local/imports /app/.local/media && chown -R node:node /app/.local
COPY --from=builder --chown=node:node /app/.next-identidad/standalone ./
COPY --from=builder --chown=node:node /app/.next-identidad/static ./.next-identidad/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=runtime-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json /app/tsconfig.json ./
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=builder --chown=node:node /app/src/generated/client-commercial ./src/generated/client-commercial
COPY --from=builder --chown=node:node /app/src/modules/identity/policy.ts /app/src/modules/identity/passwords.ts /app/src/modules/identity/bootstrap.ts ./src/modules/identity/
COPY --from=builder --chown=node:node /app/src/shared/errors.ts ./src/shared/errors.ts
COPY --from=builder --chown=node:node /app/scripts/cloud.mjs ./scripts/cloud.mjs
COPY --from=builder --chown=node:node /app/scripts/lib/terminal.mjs ./scripts/lib/terminal.mjs
USER node
EXPOSE 3000
CMD ["node", "server.js"]
