#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAZYCAT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ROOT_DIR="$(cd "${LAZYCAT_DIR}/.." && pwd)"
MANIFEST_FILE="${MANIFEST_FILE:-${LAZYCAT_DIR}/lzc-manifest.yml}"
OUT_FILE="${OUT_FILE:-${LAZYCAT_DIR}/image-map.release.txt}"
ACR_REGISTRY="${ACR_REGISTRY:-crpi-sboagovpd8ni9xzn.cn-hangzhou.personal.cr.aliyuncs.com}"
ACR_NAMESPACE="${ACR_NAMESPACE:-mint13}"
APP_NAME="${APP_NAME:-fastgpt}"
VERSION="${VERSION:-lazycat-oidc-4.17.3}"
ARCH="${ARCH:-amd64}"
PLATFORM="linux/${ARCH}"

mkdir -p "$(dirname "${OUT_FILE}")"
: > "${OUT_FILE}"

log() {
  printf '[lazycat-release-images] %s\n' "$*" >&2
}

copy_to_lazycat() {
  local kind="$1"
  local alias="$2"
  local source_image="$3"
  local output lazycat_image

  log "copying ${kind} image ${alias}: ${source_image}"
  output="$(lzc-cli appstore copy-image "${source_image}" --arch "${ARCH}")"
  printf '%s\n' "${output}"

  lazycat_image="$(printf '%s\n' "${output}" | grep -o 'registry\.lazycat\.cloud[^[:space:]]*' | tail -n 1 || true)"
  if [ -z "${lazycat_image}" ]; then
    printf 'WARN: 未从 copy-image 输出中解析到懒猫镜像地址: %s\n' "${source_image}" >&2
    return 1
  fi

  printf '%s %s %s -> %s\n' "${kind}" "${alias}" "${source_image}" "${lazycat_image}" | tee -a "${OUT_FILE}"
}

build_local_and_sync() {
  local alias="$1"
  local dockerfile="$2"
  local context="$3"
  local acr_image="${ACR_REGISTRY}/${ACR_NAMESPACE}/${APP_NAME}-${alias}:${VERSION}-${ARCH}"

  log "building ${alias} for ${PLATFORM}: ${acr_image}"
  # ACR 不接受 buildx 默认附加的 attestation/provenance 清单（OCI empty descriptor），
  # 这里显式关闭，避免 push 阶段报 unknown manifest class for application/vnd.oci.empty.v1+json。
  docker buildx build \
    --platform "${PLATFORM}" \
    -f "${dockerfile}" \
    -t "${acr_image}" \
    --provenance=false \
    --sbom=false \
    --build-arg proxy=taobao \
    --push \
    "${context}"

  copy_to_lazycat "local" "${alias}" "${acr_image}"
}

replace_fastgpt_app_image() {
  local image_map="$1"
  local file="$2"

  node -e '
    const fs = require("fs");
    const [imageMapFile, manifestFile] = process.argv.slice(1);
    const map = fs.readFileSync(imageMapFile, "utf8");
    const match = map.match(/^local\s+fastgpt-app\s+\S+\s+->\s+(registry\.lazycat\.cloud\S+)/m);
    if (!match) {
      throw new Error("fastgpt-app lazycat image not found in image-map.release.txt");
    }

    const content = fs.readFileSync(manifestFile, "utf8");
    const next = content.replace(
      /(fastgpt-app:\n(?:[^\n]*\n)*?\s+image:\s+).+/,
      `$1${match[1]}`
    );
    if (next === content) {
      throw new Error("fastgpt-app image field not found in lzc-manifest.yml");
    }
    fs.writeFileSync(manifestFile, next);
  ' "${image_map}" "${file}"
}

cd "${ROOT_DIR}"
build_local_and_sync "fastgpt-app" "lazycat/Dockerfile.lzc" "."
replace_fastgpt_app_image "${OUT_FILE}" "${MANIFEST_FILE}"

log "updated ${MANIFEST_FILE}"
log "wrote ${OUT_FILE}"
