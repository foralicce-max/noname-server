#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK_DIR="${ANDROID_SDK_ROOT:-/opt/android-sdk}"
BUILD_TOOLS="${SDK_DIR}/build-tools/35.0.0"
PLATFORM_JAR="${SDK_DIR}/platforms/android-35/android.jar"

ANDROID_DIR="${ROOT_DIR}/android"
APP_MAIN="${ANDROID_DIR}/app/src/main"
BUILD_DIR="${ANDROID_DIR}/build"
ASSETS_WWW="${BUILD_DIR}/assets/www"
DIST_DIR="${ROOT_DIR}/dist"
APK_NAME="noname-shousha-v1.11.7.apk"
KEYSTORE="${ANDROID_DIR}/release.keystore"

if [[ ! -f "${ROOT_DIR}/public/noname/index.html" ]]; then
  echo "ERROR: public/noname not found. Run npm run setup:client first." >&2
  exit 1
fi

echo "==> 清理并准备构建目录..."
rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/res-compiled" "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex" "${ASSETS_WWW}" "${DIST_DIR}"

echo "==> 生成应用图标..."
python3 - "${APP_MAIN}/res" <<'PY'
import os, struct, zlib, sys

res_dir = sys.argv[1]

def write_png(path, size):
    # Render a crisp crimson rounded-square seal icon with a gold border & inner cross motif
    bg = (146, 36, 30, 255)
    bg_dark = (108, 22, 18, 255)
    gold = (232, 192, 112, 255)
    cream = (252, 244, 224, 255)
    transparent = (0, 0, 0, 0)

    r_corner = size * 0.20
    pad = size * 0.08
    border = max(2.0, size * 0.045)

    def inside_round_rect(x, y, x0, y0, x1, y1, r):
        cx = max(x0 + r, min(x1 - r, x))
        cy = max(y0 + r, min(y1 - r, y))
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r

    # Simple geometric sword/card crest ("杀" feel via clean vector strokes)
    def in_crest(nx, ny):
        # Vertical spine
        if abs(nx - 0.5) < 0.065 and 0.20 <= ny <= 0.80:
            return True
        # Upper diagonal X cross
        if 0.22 <= ny <= 0.54:
            if abs((nx - 0.5) - (ny - 0.38) * 1.1) < 0.055:
                return True
            if abs((nx - 0.5) + (ny - 0.38) * 1.1) < 0.055:
                return True
        # Horizontal guard bar
        if abs(ny - 0.56) < 0.055 and 0.24 <= nx <= 0.76:
            return True
        # Lower diagonal legs
        if 0.56 <= ny <= 0.78:
            if abs((nx - 0.5) - (ny - 0.56) * 0.9) < 0.05:
                return True
            if abs((nx - 0.5) + (ny - 0.56) * 0.9) < 0.05:
                return True
        return False

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            if not inside_round_rect(px, py, pad, pad, size - pad, size - pad, r_corner):
                raw.extend(transparent)
                continue
            if not inside_round_rect(px, py, pad + border, pad + border, size - pad - border, size - pad - border, max(2.0, r_corner - border)):
                raw.extend(gold)
                continue
            nx, ny = px / size, py / size
            if in_crest(nx, ny):
                raw.extend(cream)
            else:
                # Subtle vertical gradient
                t = ny
                c = (
                    int(bg[0] * (1 - t) + bg_dark[0] * t),
                    int(bg[1] * (1 - t) + bg_dark[1] * t),
                    int(bg[2] * (1 - t) + bg_dark[2] * t),
                    255,
                )
                raw.extend(c)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)

for folder, sz in [("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96), ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)]:
    write_png(os.path.join(res_dir, folder, "ic_launcher.png"), sz)
PY

echo "==> 准备无名杀资源与手杀 UI 到 APK assets..."
if [[ "${ANDROID_MOVE_ASSETS:-0}" == "1" ]]; then
  rm -rf "${ASSETS_WWW}"
  mv "${ROOT_DIR}/public/noname" "${ASSETS_WWW}"
else
  cp -a "${ROOT_DIR}/public/noname/." "${ASSETS_WWW}/"
fi

node "${ROOT_DIR}/scripts/prepare-android.mjs" "${ASSETS_WWW}"

# Rename dotfiles/dotdirs so aapt2 never silently drops them
if [[ -d "${ASSETS_WWW}/node_modules/.pnpm" ]]; then
  mv "${ASSETS_WWW}/node_modules/.pnpm" "${ASSETS_WWW}/node_modules/_pnpm"
fi
if [[ -f "${ASSETS_WWW}/extension/十周年UI/.decadeui-manifest.json" ]]; then
  mv "${ASSETS_WWW}/extension/十周年UI/.decadeui-manifest.json" "${ASSETS_WWW}/extension/十周年UI/decadeui-manifest.json"
fi
if [[ -f "${ASSETS_WWW}/extension/千幻聆音/.web-version" ]]; then
  mv "${ASSETS_WWW}/extension/千幻聆音/.web-version" "${ASSETS_WWW}/extension/千幻聆音/web-version"
fi
if [[ -f "${ASSETS_WWW}/.noname-bundle.json" ]]; then
  mv "${ASSETS_WWW}/.noname-bundle.json" "${ASSETS_WWW}/noname-bundle.json"
fi
rm -f "${ASSETS_WWW}/.nomedia"

echo "==> 编译资源 (aapt2)..."
"${BUILD_TOOLS}/aapt2" compile --dir "${APP_MAIN}/res" -o "${BUILD_DIR}/res.zip"
"${BUILD_TOOLS}/aapt2" link \
  -I "${PLATFORM_JAR}" \
  --manifest "${APP_MAIN}/AndroidManifest.xml" \
  --java "${BUILD_DIR}/gen" \
  -o "${BUILD_DIR}/unsigned.apk" \
  "${BUILD_DIR}/res.zip"

echo "==> 编译 Java 源码 (javac)..."
javac -source 11 -target 11 \
  -encoding UTF-8 \
  -classpath "${PLATFORM_JAR}" \
  -d "${BUILD_DIR}/classes" \
  $(find "${BUILD_DIR}/gen" "${APP_MAIN}/java" -name "*.java")

echo "==> 转换 DEX (d8)..."
"${BUILD_TOOLS}/d8" \
  --lib "${PLATFORM_JAR}" \
  --min-api 24 \
  --output "${BUILD_DIR}/dex" \
  $(find "${BUILD_DIR}/classes" -name "*.class")

echo "==> 打包 classes.dex 与 assets..."
python3 - "${BUILD_DIR}/unsigned.apk" "${BUILD_DIR}/dex/classes.dex" "${BUILD_DIR}/assets" <<'PY'
import os, sys, zipfile

apk_path, dex_path, assets_root = sys.argv[1], sys.argv[2], sys.argv[3]
# Already-compressed formats stay stored uncompressed for faster runtime reads
STORE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp3", ".ogg", ".m4a", ".mp4", ".webm", ".woff2"}

count = 0
with zipfile.ZipFile(apk_path, "a", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    zf.write(dex_path, "classes.dex", compress_type=zipfile.ZIP_DEFLATED)
    for dirpath, _, filenames in os.walk(assets_root):
        for fname in filenames:
            full = os.path.join(dirpath, fname)
            rel = os.path.relpath(full, assets_root).replace(os.sep, "/")
            arcname = f"assets/{rel}"
            ext = os.path.splitext(fname)[1].lower()
            ctype = zipfile.ZIP_STORED if ext in STORE_EXTS else zipfile.ZIP_DEFLATED
            zf.write(full, arcname, compress_type=ctype)
            count += 1
print(f"已打包 {count} 个资源文件到 APK")
PY

echo "==> 对齐 APK (zipalign)..."
"${BUILD_TOOLS}/zipalign" -f -p 4 "${BUILD_DIR}/unsigned.apk" "${BUILD_DIR}/aligned.apk"
rm -f "${BUILD_DIR}/unsigned.apk"
if [[ "${ANDROID_MOVE_ASSETS:-0}" == "1" ]]; then
  rm -rf "${BUILD_DIR}/assets"
fi

if [[ ! -f "${KEYSTORE}" ]]; then
  echo "==> 生成本地签名密钥..."
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -alias noname \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=Noname Shousha,O=Community,C=CN" >/dev/null 2>&1
fi

echo "==> 签名并校验 APK (apksigner)..."
OUTPUT_APK="${DIST_DIR}/${APK_NAME}"
"${BUILD_TOOLS}/apksigner" sign \
  --ks "${KEYSTORE}" \
  --ks-key-alias noname \
  --ks-pass pass:android \
  --key-pass pass:android \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "${OUTPUT_APK}" \
  "${BUILD_DIR}/aligned.apk"

"${BUILD_TOOLS}/apksigner" verify --verbose "${OUTPUT_APK}" | head -n 10
ls -lh "${OUTPUT_APK}"
echo "==> 构建完成: ${OUTPUT_APK}"
