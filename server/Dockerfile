FROM oven/bun:1
WORKDIR /app
COPY server.ts og.png logo.png ./
COPY guides ./guides
ENV NODE_ENV=production
CMD ["bun", "server.ts"]
