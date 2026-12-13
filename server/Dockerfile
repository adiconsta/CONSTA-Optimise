FROM oven/bun:1
WORKDIR /app
COPY server.ts ghiduri.ts og.png logo.png overlay.html ./
COPY guides ./guides
COPY legal ./legal
COPY media ./media
ENV NODE_ENV=production
CMD ["bun", "server.ts"]
