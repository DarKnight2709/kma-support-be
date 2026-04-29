# ---------- Stage 1: Build ----------
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --force && npm cache clean --force

COPY . .
RUN npm run build

# ---------- Stage 2: Production ----------
FROM node:22-alpine AS production

WORKDIR /app

# OCI labels (helpful in Harbor)
LABEL org.opencontainers.image.title="kma-training-support-backend" \
      org.opencontainers.image.source="kma-training-support" \
      org.opencontainers.image.description="KMA Training Support backend (NestJS)" \
      org.opencontainers.image.licenses="UNLICENSED"

# Cài PostgreSQL client và su-exec (để chuyển user trong entrypoint)
RUN apk add --no-cache postgresql-client su-exec tar

# Tạo user non-root
RUN addgroup -S kma-training-support-be && adduser -S kma-training-support-be -G kma-training-support-be

# Chỉ copy những thứ cần cho runtime
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/templates ./templates
COPY --from=builder /app/templates /opt/templates

# Copy entrypoint script
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Tạo các thư mục cần thiết và set quyền trước khi chuyển user
RUN mkdir -p /app/keys /app/backup /app/templates && \
    chown -R kma-training-support-be:kma-training-support-be /app/keys /app/backup /app/templates && \
    chmod -R 755 /app/keys /app/backup /app/templates

ENV NODE_ENV=production

EXPOSE 4000 4001

# Healthcheck: verify TCP port is accepting connections (no dedicated /health endpoint)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "const net=require('net');const port=Number(process.env.PORT||4000);const s=net.createConnection({host:'127.0.0.1',port});s.on('connect',()=>{s.end();process.exit(0)});s.on('error',()=>process.exit(1));"

# Entrypoint sẽ fix quyền và chuyển sang user non-root
# Chạy với root để có thể fix quyền, sau đó chuyển sang user non-root
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/src/main.js"]
