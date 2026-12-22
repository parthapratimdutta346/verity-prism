FROM node:22-alpine

WORKDIR /app

COPY server.js ./
COPY public ./public

ENV NODE_ENV=production \
    PORT=3456

RUN addgroup -S verity && adduser -S verity -G verity && chown -R verity:verity /app
USER verity

EXPOSE 3456

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3456/api/health || exit 1

CMD ["node", "server.js"]
