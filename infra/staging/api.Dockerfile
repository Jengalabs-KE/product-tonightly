# Plansy API and worker for staging. Same image, two commands (see compose.yaml).
FROM node:22.23-slim AS build
ENV CI=1 PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY . .
# The API also imports services/notify by path, so its own packages (contracts) are installed too.
RUN pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter "@tonightly/api..." --filter "@tonightly/ranking..." --filter "@tonightly/notify..." \
 && pnpm --filter "@tonightly/api..." build

FROM node:22.23-slim
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo /repo
USER node
EXPOSE 5185
CMD ["node", "apps/api/dist/server.js"]
