#!/usr/bin/env bash
set -euo pipefail

REGISTRY="${REGISTRY:-reg.vittapcode.id.vn}"
IMAGE_NAMESPACE="${IMAGE_NAMESPACE:-kma-training-support}"
IMAGE_NAME="${IMAGE_NAME:-backend}"
TAG="${TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%Y%m%d-%H%M%S)}"

PLATFORM="${PLATFORM:-linux/amd64}"
PUSH="${PUSH:-1}"

IMAGE="${REGISTRY}/${IMAGE_NAMESPACE}/${IMAGE_NAME}:${TAG}"

echo "Building ${IMAGE}"

docker buildx build \
  --platform "${PLATFORM}" \
  -t "${IMAGE}" \
  --load \
  .

if [[ "${PUSH}" == "1" ]]; then
  echo "Pushing ${IMAGE}"
  docker push "${IMAGE}"
else
  echo "Skipping push (PUSH=${PUSH})"
fi

echo "Done: ${IMAGE}"
