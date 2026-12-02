FROM node:24.22-bookworm AS development

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci \
  && sha256sum package-lock.json | awk '{print $1}' > node_modules/.install-hash

COPY docker-entrypoint.dev.sh /usr/local/bin/docker-entrypoint.dev.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.dev.sh

EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.dev.sh"]
CMD ["npx", "nest", "start", "--watch"]

FROM development AS build

COPY . .
RUN npx prisma generate && npm run build

FROM node:24.22-bookworm-slim AS production

WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json /app/package-lock.json /app/prisma.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER node
EXPOSE 3000
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
