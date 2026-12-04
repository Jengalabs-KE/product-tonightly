# Plansy web app for staging (next build, then next start inside the private network).
FROM node:22.23-slim AS build
ARG PUBLIC_API_URL
ARG PUBLIC_SITE_URL
ENV CI=1 PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_TONIGHTLY_API_URL=$PUBLIC_API_URL \
    NEXT_PUBLIC_API_URL=$PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$PUBLIC_SITE_URL
RUN corepack enable
WORKDIR /repo
COPY . .
# The API is installed too: the web app type-checks against contract files in apps/api/src.
# Ranking is installed because the API imports packages/ranking/src by path.
RUN pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter "@tonightly/web..." --filter "@tonightly/api..." --filter "@tonightly/ranking..." \
 && pnpm --filter "@tonightly/web..." build

FROM node:22.23-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo
COPY --from=build --chown=node:node /repo /repo
USER node
WORKDIR /repo/apps/web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--port", "3000", "--hostname", "0.0.0.0"]
