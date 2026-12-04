# Plansy API and worker for staging. Same image, two commands (see compose.yaml).
FROM node:22.23-slim AS build
ENV CI=1 PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY . .
# The API imports packages/ranking/src by path, so ranking and its packages (geo) are installed too.
RUN pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter "@tonightly/api..." --filter "@tonightly/ranking..." \
 && pnpm --filter "@tonightly/api..." build

FROM node:22.23-slim
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo /repo
USER node
EXPOSE 5185
CMD ["node", "apps/api/dist/server.js"]
