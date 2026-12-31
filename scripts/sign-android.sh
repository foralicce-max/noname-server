#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_DIR="${ROOT_DIR}/android/build"
APKSIGNER="${ANDROID_SDK_ROOT:-/opt/android-sdk}/build-tools/35.0.0/apksigner"
KEYSTORE="${ANDROID_KEYSTORE_PATH:-${ROOT_DIR}/android/release.keystore}"
OUTPUT_APK="${ROOT_DIR}/dist/noname-shousha-v1.11.7.apk"
EXPECTED_CERT_SHA256="7797a7978ddb6bfd9c093ebc187e77a8d24d023040cf7a5c7c94a3bf1fd55cc1"

if [[ ! -s "$KEYSTORE" || -z "${ANDROID_KEYSTORE_PASSWORD:-}" ]]; then
  echo "缺少固定签名密钥或密码，请查看 LOCAL_DEVELOPMENT.md 第 5 节。" >&2
  exit 1
fi

# Keep unverified output out of dist even if the configured key is replaced.
signed="${BUILD_DIR}/signed.apk"
"$APKSIGNER" sign \
  --ks "$KEYSTORE" --ks-type PKCS12 --ks-key-alias noname \
  --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEYSTORE_PASSWORD \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$signed" "${BUILD_DIR}/aligned.apk"
unset ANDROID_KEYSTORE_PASSWORD

report="$("$APKSIGNER" verify --verbose --print-certs "$signed")"
fingerprint="$(awk '/^Signer #[0-9]+ certificate SHA-256 digest:/ {print tolower($NF)}' <<< "$report")"
if [[ "$fingerprint" != "$EXPECTED_CERT_SHA256" ]]; then
  echo "APK 签名证书与固定指纹不符，停止发布。" >&2
  exit 1
fi
echo "Verified release certificate SHA-256: $fingerprint"
mkdir -p "${ROOT_DIR}/dist"
mv -f "$signed" "$OUTPUT_APK"
ls -lh "$OUTPUT_APK"
