FROM node:22-bookworm-slim AS build

WORKDIR /app

ARG VITE_JASON_CASINO_NETWORK
ARG VITE_JASON_CASINO_PACKAGE_ID
ARG VITE_JASON_CASINO_HOUSE_ID
ARG VITE_JASON_CASINO_REVENUE_CONFIG_ID
ARG VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID
ARG VITE_JASON_CASINO_PACKAGE_LINEAGE
ARG VITE_JASON_CASINO_JASON_HOUSE_ID
ARG VITE_JASON_CASINO_JASON_TABLE_ID
ARG VITE_JASON_SPORTS_NETWORK
ARG VITE_JASON_SPORTS_PACKAGE_ID
ARG VITE_JASON_SPORTS_JASON_COIN_TYPE
ENV VITE_JASON_CASINO_NETWORK=$VITE_JASON_CASINO_NETWORK
ENV VITE_JASON_CASINO_PACKAGE_ID=$VITE_JASON_CASINO_PACKAGE_ID
ENV VITE_JASON_CASINO_HOUSE_ID=$VITE_JASON_CASINO_HOUSE_ID
ENV VITE_JASON_CASINO_REVENUE_CONFIG_ID=$VITE_JASON_CASINO_REVENUE_CONFIG_ID
ENV VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID=$VITE_JASON_CASINO_ORIGINAL_PACKAGE_ID
ENV VITE_JASON_CASINO_PACKAGE_LINEAGE=$VITE_JASON_CASINO_PACKAGE_LINEAGE
ENV VITE_JASON_CASINO_JASON_HOUSE_ID=$VITE_JASON_CASINO_JASON_HOUSE_ID
ENV VITE_JASON_CASINO_JASON_TABLE_ID=$VITE_JASON_CASINO_JASON_TABLE_ID
ENV VITE_JASON_SPORTS_NETWORK=$VITE_JASON_SPORTS_NETWORK
ENV VITE_JASON_SPORTS_PACKAGE_ID=$VITE_JASON_SPORTS_PACKAGE_ID
ENV VITE_JASON_SPORTS_JASON_COIN_TYPE=$VITE_JASON_SPORTS_JASON_COIN_TYPE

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
COPY --from=build /app/casino-store.mjs ./casino-store.mjs
COPY --from=build /app/manual-news-store.mjs ./manual-news-store.mjs
COPY --from=build /app/scam-case-store.mjs ./scam-case-store.mjs
COPY --from=build /app/crew-store.mjs ./crew-store.mjs
COPY --from=build /app/twitter-post.mjs ./twitter-post.mjs
COPY --from=build /app/sports-settlement.mjs ./sports-settlement.mjs
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/artifacts/jason-sui-launch/dist/public ./artifacts/jason-sui-launch/dist/public

CMD ["node", "railway-server.mjs"]