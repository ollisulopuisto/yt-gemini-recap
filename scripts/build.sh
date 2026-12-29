#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('${ROOT_DIR}/extension/manifest.json').version")"
PKG_NAME="yt-gemini-recap"
OUT_ZIP="${ROOT_DIR}/dist/${PKG_NAME}-v${VERSION}.zip"
STAGE_DIR="$(mktemp -d)"

trap 'rm -rf "${STAGE_DIR}"' EXIT

mkdir -p "${ROOT_DIR}/dist" "${STAGE_DIR}/${PKG_NAME}"
cp -R "${ROOT_DIR}/extension/." "${STAGE_DIR}/${PKG_NAME}/"
find "${STAGE_DIR}/${PKG_NAME}" \( \
  -name '.DS_Store' -o -name '*~' -o -name '*.bak' \
  -o -name '*.backup' -o -name '*.swp' -o -name '*.swo' \
\) -delete

rm -f "${OUT_ZIP}"
(
  cd "${STAGE_DIR}"
  zip -r -q "${OUT_ZIP}" "${PKG_NAME}"
)

echo "Built ${OUT_ZIP}"
