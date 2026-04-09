#!/bin/bash

set -e

# ========================
# CONFIG
# ========================
REGISTRY="reg.vittapcode.id.vn"
PROJECT="kma-training-support"
IMAGE_NAME="backend"

# Lấy version từ tham số hoặc default
VERSION=${1:-$(node -p "require('./package.json').version")}
LATEST_TAG="latest"

FULL_IMAGE="$REGISTRY/$PROJECT/$IMAGE_NAME"

# ========================
# CHECK DOCKER
# ========================
if ! command -v docker &> /dev/null
then
    echo "❌ Docker chưa được cài!"
    exit 1
fi

# ========================
# LOGIN HARBOR
# ========================
echo "🔐 Login vào Harbor..."
docker login $REGISTRY

# ========================
# CREATE / USE BUILDER
# ========================
BUILDER_NAME="multibuilder"

if ! docker buildx inspect $BUILDER_NAME > /dev/null 2>&1; then
    echo "🔧 Tạo builder mới..."
    docker buildx create --name $BUILDER_NAME --use
else
    echo "🔧 Sử dụng builder có sẵn..."
    docker buildx use $BUILDER_NAME
fi

# ========================
# BUILD & PUSH
# ========================
echo "🚀 Build và push image..."

docker buildx build \
  --platform linux/amd64,linux/arm64 \
  --tag $FULL_IMAGE:$LATEST_TAG \
  --tag $FULL_IMAGE:"$VERSION" \
  --cache-from=type=registry,ref=$FULL_IMAGE:buildcache \
  --cache-to=type=registry,ref=$FULL_IMAGE:buildcache,mode=max \
  --push \
  -f Dockerfile \
  .

echo "✅ Done!"
echo "📦 Image:"
echo "   - $FULL_IMAGE:$LATEST_TAG"
echo "   - $FULL_IMAGE:$VERSION"