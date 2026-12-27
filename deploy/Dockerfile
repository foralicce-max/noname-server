# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder

ARG NONAME_VERSION=v1.11.7
ARG CLIENT_MODE=core
ARG DECADE_UI_REF=31182847b16f820ab1cb738feeb0957459e5c99e
ARG DEFAULT_UI_STYLE=off

WORKDIR /app

RUN apk add --no-cache unzip

COPY package.json ./
RUN npm install --omit=dev

COPY scripts/fetch-client.mjs scripts/fetch-decadeui.mjs scripts/extract-zip.mjs scripts/fetch-qhly.mjs ./scripts/
RUN node scripts/fetch-client.mjs --mode "${CLIENT_MODE}" --version "${NONAME_VERSION}" \
 && if [ "${DEFAULT_UI_STYLE}" != "classic" ]; then node scripts/fetch-decadeui.mjs --mode "${CLIENT_MODE}" --ref "${DECADE_UI_REF}"; fi
RUN node scripts/fetch-qhly.mjs

FROM node:22-alpine AS runtime

ARG NONAME_VERSION=v1.11.7
ARG DECADE_UI_REF=31182847b16f820ab1cb738feeb0957459e5c99e
ARG DEFAULT_UI_STYLE=off

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    NONAME_VERSION=${NONAME_VERSION} \
    DECADE_UI_REF=${DECADE_UI_REF} \
    DEFAULT_UI_STYLE=${DEFAULT_UI_STYLE} \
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
