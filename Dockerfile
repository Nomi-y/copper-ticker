# 1. Install all dependencies (including dev) for typechecking and testing.
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# 2. Typecheck and run the test suite. A failure here aborts the whole build.
FROM deps AS test
COPY tsconfig.json bunfig.toml ./
COPY src ./src
COPY test ./test
RUN bunx tsc --noEmit
RUN bun test

# 3. Install production-only dependencies (no devDependencies).
FROM oven/bun:1 AS prod-deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# 4. Runtime image: production deps + the source that passed the test stage.
#    Copying from `test` makes this stage depend on it, so the image can only
#    build if the tests pass.
FROM oven/bun:1 AS release
WORKDIR /app
ENV NODE_ENV=production
ENV DATABASE_PATH=/app/copper.db
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=test /app/package.json /app/tsconfig.json ./
COPY --from=test /app/src ./src
CMD ["bun", "run", "src/index.ts"]
