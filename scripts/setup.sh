#!/usr/bin/env bash
# One-time install. Needs: python3, node/npm, ffmpeg. Everything lands in $ESC_HOME.
set -euo pipefail
H="${ESC_HOME:-$HOME/.cache/escalation-shorts}"; mkdir -p "$H/model"
PIP="python3 -m pip install -q"; $PIP kokoro-onnx soundfile numpy scipy playwright 2>/dev/null || $PIP --break-system-packages kokoro-onnx soundfile numpy scipy playwright
python3 -m playwright install chromium >/dev/null 2>&1 || echo "note: 'playwright install chromium' failed; ok if a browser is already installed"
[ -d "$H/node_modules/three" ] || npm i --prefix "$H" --silent three @fontsource/fredoka @fontsource/archivo-black
R=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.int8.onnx voices-v1.0.bin; do [ -s "$H/model/$f" ] || { curl -fSL -o "$H/model/$f.part" "$R/$f" && mv "$H/model/$f.part" "$H/model/$f"; }; done
echo "ready: $H"
