FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY build.mjs index.html CREDITS.md ./
COPY src ./src
COPY shared ./shared
COPY assets ./assets
RUN node build.mjs

FROM node:22-alpine
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server/src ./src
COPY --from=web /app/server/sim ./sim
COPY shared /app/shared
COPY --from=web /app/dist /app/web
ENV NODE_ENV=production PORT=6767 WEB_DIR=/app/web
EXPOSE 6767
RUN mkdir -p /data && chown node:node /data
ENV DATA_DIR=/data
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:6767/healthz || exit 1
CMD ["node", "src/index.js"]
