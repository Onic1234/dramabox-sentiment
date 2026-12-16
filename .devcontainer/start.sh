#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Ikuti upstream branch aktif tanpa merge, rebase, atau menimpa pekerjaan lokal.
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Ada perubahan lokal. Lewati git pull dan gunakan kode saat ini." >&2
elif ! git rev-parse --verify --quiet '@{upstream}' >/dev/null; then
  echo "Branch belum memiliki upstream. Gunakan kode saat ini." >&2
elif ! GIT_TERMINAL_PROMPT=0 git pull --ff-only; then
  echo "Git pull gagal. Periksa koneksi atau riwayat branch. Gunakan kode saat ini." >&2
fi

# Simpan penanda di luar repository dan tulis hanya setelah pip berhasil.
stamp="$HOME/.cache/dramabox/requirements.sha256"
checksum=$(sha256sum backend/requirements.txt)
if [[ ! -f "$stamp" || "$(<"$stamp")" != "$checksum" ]]; then
  python -m pip install --index-url https://download.pytorch.org/whl/cpu torch
  python -m pip install -r backend/requirements.txt
  mkdir -p "$(dirname "$stamp")"
  printf '%s\n' "$checksum" > "$stamp"
fi

nohup python -u -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 \
  > /tmp/dramabox-api.log 2>&1 < /dev/null &
echo "FastAPI sedang dimulai. Cek log dengan tail -f /tmp/dramabox-api.log"
