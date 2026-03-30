# ---------- Stage 1: Build ----------
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Stage 2: Production ----------
FROM node:22-alpine AS production

WORKDIR /app

# Cài PostgreSQL client và su-exec (để chuyển user trong entrypoint)
RUN apk add --no-cache postgresql-client su-exec tar

# Tạo user non-root
RUN addgroup -S kma-training-support-be && adduser -S kma-training-support-be -G kma-training-support-be

# Chỉ copy những thứ cần cho runtime
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist

# Copy entrypoint script
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Tạo các thư mục cần thiết và set quyền trước khi chuyển user
RUN mkdir -p /app/keys /app/backup && \
    chown -R kma-training-support-be:kma-training-support-be /app/keys /app/backup && \
    chmod -R 755 /app/keys /app/backup

ENV NODE_ENV=production

EXPOSE 4000 4001

# Entrypoint sẽ fix quyền và chuyển sang user non-root
# Chạy với root để có thể fix quyền, sau đó chuyển sang user non-root
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/src/main.js"]
