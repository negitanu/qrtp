FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY scripts/build.js scripts/build.js
COPY src/ src/
RUN npm run build:server

FROM node:24-trixie-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends 7zip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 QRTP_REQUIRE_TMPFS=1 SEVEN_ZIP=/usr/bin/7z
COPY package.json ./
COPY --from=build /app/src/server/ src/server/
COPY --from=build /app/src/shared/ src/shared/
COPY --from=build /app/dist/server/ dist/server/
USER node
EXPOSE 8787
CMD ["node", "src/server/index.js"]
