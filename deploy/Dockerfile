# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder

ARG NONAME_VERSION=v1.11.7
ARG CLIENT_MODE=core

WORKDIR /app

RUN apk add --no-cache unzip

COPY package.json ./
RUN npm install --omit=dev

COPY scripts/fetch-client.mjs ./scripts/fetch-client.mjs
RUN node scripts/fetch-client.mjs --mode "${CLIENT_MODE}" --version "${NONAME_VERSION}"

FROM node:22-alpine AS runtime

ARG NONAME_VERSION=v1.11.7

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    NONAME_VERSION=${NONAME_VERSION} \
    TRUST_PROXY=true

WORKDIR /app

COPY --chown=node:node package.json ./
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/public ./public
COPY --chown=node:node src ./src

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/cli.js"]
