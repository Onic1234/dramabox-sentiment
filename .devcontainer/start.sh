#!/usr/bin/env bash
set -euo pipefail
mode="${1:-manual}"
log=/tmp/dramabox-api.log
exec >>"$log" 2>&1
echo "[$(date -Is)] Startup DramaBox ($mode)"
trap 'echo "Startup gagal pada baris $LINENO (status $?)."' ERR
cd "$(dirname "$0")/.."

attach_stamp=/tmp/dramabox-port-attached.stamp

ready() {
  curl -fsS --max-time 2 http://127.0.0.1:8000/ 2>/dev/null |
    grep -Eq '"status"[[:space:]]*:[[:space:]]*"ready"'
}

is_public_enabled() {
  [[ -n "${CODESPACE_NAME:-}" &&
     "$(git config --local --get dramabox.publicCodespace || true)" == "$CODESPACE_NAME" ]]
}

publish_port_once() {
  local reason="$1"
  is_public_enabled || return 0
  (
    exec 8>/tmp/dramabox-port.lock
    flock 8
    if [[ "$reason" == attach && -f "$attach_stamp" ]]; then
      exit 0
    fi
    if bash .devcontainer/public-port.sh 8>&- 9>&-; then
      if [[ "$reason" == attach ]]; then
        printf '%s\n' "$(date -Is)" > "$attach_stamp"
      fi
    else
      echo "Gagal membuka port otomatis ($reason). FastAPI tetap aktif. Cek Ports > 8000 > Port Visibility."
    fi
  )
}

schedule_first_attach_publish() {
  [[ "$mode" == attach ]] || return 0
  [[ ! -f "$attach_stamp" ]] || return 0
  is_public_enabled || return 0

  # Berjalan di latar belakang agar terminal attach tidak tertahan, lalu tunggu port-forward VS Code stabil.
  nohup bash -c '
    set -euo pipefail
    cd "$1"
    attach_stamp="$2"
    for ((i=0; i<180; i++)); do
      if curl -fsS --max-time 2 http://127.0.0.1:8000/ 2>/dev/null |
         grep -Eq "\"status\"[[:space:]]*:[[:space:]]*\"ready\""; then
        break
      fi
      sleep 1
    done
    sleep 6
    exec 8>/tmp/dramabox-port.lock
    flock 8
    if [[ -f "$attach_stamp" ]]; then
      exit 0
    fi
    if bash .devcontainer/public-port.sh 8>&-; then
      printf "%s\n" "$(date -Is)" > "$attach_stamp"
      echo "Port 8000 dipastikan Public setelah editor attach pertama."
    else
      echo "Gagal membuka port otomatis (attach). FastAPI tetap aktif. Cek Ports > 8000 > Port Visibility."
    fi
  ' _ "$PWD" "$attach_stamp" >>"$log" 2>&1 </dev/null 9>&- &
}

on_ready() {
  echo "FastAPI siap di port 8000."
  if [[ "$1" == start ]]; then
    publish_port_once start
  elif [[ "$1" == attach && ! -f "$attach_stamp" ]]; then
    schedule_first_attach_publish
  fi
}

# Uvicorn mewarisi kunci ini sampai proses berhenti, termasuk saat model dimuat.
exec 9>/tmp/dramabox-api.lock
if ! flock -n 9; then
  echo "Startup atau server DramaBox sudah berjalan."
  schedule_first_attach_publish
  exit 0
fi

if ready; then
  on_ready "$mode"
  exit 0
fi

# Bersihkan penanda attach saat memulai sesi uvicorn baru.
rm -f "$attach_stamp"

# Ikuti upstream branch aktif tanpa merge, rebase, atau menimpa pekerjaan lokal.
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Ada perubahan lokal. Lewati git pull dan gunakan kode saat ini." >&2
elif ! git rev-parse --verify --quiet '@{upstream}' >/dev/null; then
  echo "Branch belum memiliki upstream. Gunakan kode saat ini." >&2
elif ! GIT_TERMINAL_PROMPT=0 timeout 30s git pull --ff-only; then
  echo "Git pull gagal. Periksa koneksi atau riwayat branch. Gunakan kode saat ini." >&2
fi

# Simpan penanda di luar repository dan tulis hanya setelah pip berhasil.
stamp="$HOME/.cache/dramabox/requirements.sha256"
checksum=$(sha256sum backend/requirements.txt)
if [[ ! -f "$stamp" || "$(<"$stamp")" != "$checksum" ]] ||
   ! python -c 'from importlib.util import find_spec; import sys; required = ("torch", "transformers", "uvicorn", "fastapi", "pydantic", "pandas", "openpyxl", "wordcloud", "PIL"); has_multipart = find_spec("python_multipart") is not None or find_spec("multipart") is not None; sys.exit(any(find_spec(m) is None for m in required) or not has_multipart)'; then
  python -m pip install --index-url https://download.pytorch.org/whl/cpu torch
  python -m pip install -r backend/requirements.txt
  mkdir -p "$(dirname "$stamp")"
  printf '%s\n' "$checksum" > "$stamp"
fi

echo "Memulai FastAPI di port 8000..."
nohup setsid python -u -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 </dev/null &
pid=$!
for ((i=0; i<120; i++)); do
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "Uvicorn berhenti sebelum siap. Periksa pesan di atas."
    exit 1
  fi
  if ready; then
    on_ready "$mode"
    exit 0
  fi
  sleep 1
done
echo "FastAPI belum siap setelah 120 pemeriksaan. Periksa proses $pid."
exit 1
