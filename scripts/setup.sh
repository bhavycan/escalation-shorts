#!/usr/bin/env bash
# One-time install. Needs: python3, node/npm, ffmpeg. Everything lands in $ESC_HOME.
#   bash setup.sh              base + Kokoro voice
#   bash setup.sh chatterbox   also the expressive Chatterbox voice (about 10 GB; needs pypi.org and huggingface.co)
set -euo pipefail
H="${ESC_HOME:-$HOME/.cache/escalation-shorts}"; mkdir -p "$H/model"
PIP="python3 -m pip install -q"; $PIP kokoro-onnx soundfile numpy scipy playwright 2>/dev/null || $PIP --break-system-packages kokoro-onnx soundfile numpy scipy playwright
python3 -m playwright install chromium >/dev/null 2>&1 || echo "note: 'playwright install chromium' failed; ok if a browser is already installed"
[ -d "$H/node_modules/three" ] || npm i --prefix "$H" --silent three @fontsource/fredoka @fontsource/archivo-black
R=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.int8.onnx voices-v1.0.bin; do [ -s "$H/model/$f" ] || { curl -fSL -o "$H/model/$f.part" "$R/$f" && mv "$H/model/$f.part" "$H/model/$f"; }; done
if [ "${1:-}" = chatterbox ]; then   # own environment: it pins old library versions
  [ -x "$H/cbenv/bin/python" ] || python3 -m venv "$H/cbenv"
  "$H/cbenv/bin/pip" install -q chatterbox-tts==0.1.7 "setuptools<81" soundfile
  "$H/cbenv/bin/python" -c "from chatterbox.tts import ChatterboxTTS" 2>/dev/null && echo "chatterbox: ready"
fi
echo "ready: $H"
