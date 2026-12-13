FROM node:24-bookworm-slim AS build
ENV NEXT_TELEMETRY_DISABLED=1 CI=true
# Keep the build root distinct from the /app route during Next.js prerendering.
WORKDIR /build
RUN npm install -g pnpm@10.27.0 --no-audit --no-fund
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm check && pnpm test && pnpm build && pnpm smoke
RUN mkdir /prod && cp package.json pnpm-lock.yaml /prod/ && \
    cd /prod && pnpm install --offline --prod --frozen-lockfile

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 ZHIXING_DB=/data/zhixing.db ZHIXING_MODEL_FILE=/data/.zhixing/model.json
COPY --from=build /prod/ ./
COPY --from=build /build/next.config.mjs ./
COPY --from=build /build/.next ./.next
COPY --from=build /build/public ./public
USER node
CMD ["sh", "-ec", "case \"$ZHIXING_ORIGIN\" in https://?*) ;; *) echo 'Set ZHIXING_ORIGIN to an HTTPS origin' >&2; exit 1;; esac; exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3210"]
