FROM oven/bun:latest

WORKDIR /app

COPY package.json bun.lock* ./

RUN bun install --frozen-lockfile

COPY . .

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/copper.db

CMD ["bun", "run", "src/index.ts"]
