# Plansy web app for staging (next build, then next start inside the private network).
# The build names no site address: the browser calls /_api (the front door's route to the API) on the address
# the page was opened from, and links follow that address too.
FROM node:22.23-slim AS build
ARG PUBLIC_LANDING_URL
ENV CI=1 PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_TONIGHTLY_API_URL=/_api \
    NEXT_PUBLIC_API_URL=/_api \
    NEXT_PUBLIC_LANDING_URL=$PUBLIC_LANDING_URL
RUN corepack enable
WORKDIR /repo
COPY . .
# The API is installed too: the web app type-checks against contract files in apps/api/src.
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
