FROM node:24.22-bookworm-slim AS development

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci \
  && sha256sum package-lock.json | awk '{print $1}' > node_modules/.install-hash

COPY docker-entrypoint.dev.sh /usr/local/bin/docker-entrypoint.dev.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.dev.sh

EXPOSE 4200
ENTRYPOINT ["docker-entrypoint.dev.sh"]
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--port", "4200"]

FROM development AS build

COPY . .
ENV NODE_OPTIONS=--max-old-space-size=4096
RUN npx ng build

FROM node:24.22-bookworm-slim AS production

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist

USER node
EXPOSE 4000
CMD ["node", "dist/ui/server/server.mjs"]
