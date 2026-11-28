# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS dev
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

FROM dev AS api-build
RUN npm run build:api && npm prune --omit=dev

FROM node:22-bookworm-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-build /app/node_modules ./node_modules
COPY --from=api-build /app/package.json ./package.json
COPY --from=api-build /app/dist-api ./dist-api
COPY db/migrations ./db/migrations
USER node
EXPOSE 3000
CMD ["node", "dist-api/server/index.js"]

FROM dev AS web-build
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_SITE_DOMAIN
ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID VITE_SITE_DOMAIN=$VITE_SITE_DOMAIN
RUN test -n "$VITE_FIREBASE_API_KEY" && test -n "$VITE_FIREBASE_AUTH_DOMAIN" && test -n "$VITE_FIREBASE_PROJECT_ID" && test -n "$VITE_SITE_DOMAIN" && npm run build:web

FROM caddy:2.10-alpine AS web
COPY --from=web-build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
