FROM oven/bun:1
WORKDIR /app
COPY package.json ./
RUN bun install --production
COPY bot.ts ./
ENV NODE_ENV=production
CMD ["bun", "bot.ts"]
