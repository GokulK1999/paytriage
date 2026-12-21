# The API. The web app is a set of static files and needs no container in production.

FROM node:22-slim AS source
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/explain/package.json packages/explain/
COPY packages/fixtures/package.json packages/fixtures/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY eval/package.json eval/
# Runs again only when a package file changes, so most builds reuse it.
RUN npm ci
COPY . .

FROM source AS build
RUN npm run build:api

# Same package files, but without tools such as TypeScript and Vite.
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=source /app/package.json /app/package-lock.json ./
COPY --from=source /app/packages/core/package.json packages/core/
COPY --from=source /app/packages/explain/package.json packages/explain/
COPY --from=source /app/apps/api/package.json apps/api/
RUN npm ci --omit=dev --workspace @paytriage/api --workspace @paytriage/core --workspace @paytriage/explain && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
# Containers are reached from outside, so listening on 127.0.0.1 would not work.
ENV HOST=0.0.0.0
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
