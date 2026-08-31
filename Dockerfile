FROM node:22-bookworm-slim AS build

WORKDIR /app

RUN corepack enable

COPY . .

RUN pnpm install --frozen-lockfile
RUN PORT=3000 BASE_PATH=/ pnpm --filter @workspace/jason-sui-launch run build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production

COPY --from=build /app/railway-server.mjs ./railway-server.mjs
COPY --from=build /app/admin-auth.mjs ./admin-auth.mjs
COPY --from=build /app/db-store.mjs ./db-store.mjs
COPY --from=build /app/manual-news-store.mjs ./manual-news-store.mjs
COPY --from=build /app/scam-case-store.mjs ./scam-case-store.mjs
COPY --from=build /app/crew-store.mjs ./crew-store.mjs
COPY --from=build /app/twitter-post.mjs ./twitter-post.mjs
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/artifacts/jason-sui-launch/dist/public ./artifacts/jason-sui-launch/dist/public

CMD ["node", "railway-server.mjs"]