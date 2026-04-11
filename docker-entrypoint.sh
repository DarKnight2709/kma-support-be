#!/bin/sh
set -e

# Lấy UID và GID của user kma-training-support-be
USER_UID=$(id -u kma-training-support-be 2>/dev/null || echo "1000")
USER_GID=$(id -g kma-training-support-be 2>/dev/null || echo "1000")

# Đảm bảo thư mục keys và backup tồn tại
mkdir -p /app/keys /app/backup /app/templates

# Fix quyền cho thư mục keys và backup
# Cố gắng chown (có thể fail nếu mount volume từ host với quyền khác)
chown -R ${USER_UID}:${USER_GID} /app/keys 2>/dev/null || true
chown -R ${USER_UID}:${USER_GID} /app/backup 2>/dev/null || true
chown -R ${USER_UID}:${USER_GID} /app/templates 2>/dev/null || true

# Fix quyền cho thư mục
chmod -R 755 /app/keys 2>/dev/null || true
chmod -R 755 /app/backup 2>/dev/null || true
chmod -R 755 /app/templates 2>/dev/null || true

# Nếu mount volume từ host, cố gắng fix quyền cho các thư mục con
if [ -d "/app/backup" ]; then
    # Fix quyền cho tất cả thư mục con trong backup (nếu có)
    find /app/backup -type d -exec chmod 755 {} \; 2>/dev/null || true
    find /app/backup -type f -exec chmod 644 {} \; 2>/dev/null || true
    # Cố gắng chown (có thể fail nếu mount từ host với quyền khác)
    find /app/backup -type d -exec chown ${USER_UID}:${USER_GID} {} \; 2>/dev/null || true
    find /app/backup -type f -exec chown ${USER_UID}:${USER_GID} {} \; 2>/dev/null || true
fi

# Nếu thư mục templates trên host rỗng → copy từ image
if [ ! -d "/app/templates" ] || [ -z "$(ls -A /app/templates 2>/dev/null)" ]; then
  echo "📦 Copy templates từ image → host volume..."

  mkdir -p /app/templates
  cp -r /opt/templates/* /app/templates/
fi

# Chuyển sang user non-root và chạy ứng dụng
exec su-exec kma-training-support-be "$@"

