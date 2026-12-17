#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
umask 077

# Termux-side, isolated candidate runner. It never edits NOMAD_HOME, changes the
# managed llama-server binary, or changes OFFGRID settings. Run with `start
# qwen25`, `start qwen3`, `start embedding`, `status`, or `stop`.

ACTION="${1:-status}"
MODEL_KIND="${2:-qwen25}"
THREADS="${3:-1}"
THREADS_BATCH="${4:-1}"
CANDIDATE="$HOME/nomad-ai-candidate-v120"
BIN="$CANDIDATE/llama-server"
PIDFILE="$CANDIDATE/candidate.pid"
LOG=/sdcard/Download/ai-candidate-v120.log
STAGED=/sdcard/Download/llama-server-v120-kleidi
EXPECTED_SHA=f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d
PORT=11501

is_candidate_pid() {
  local pid="$1" cmd
  [[ "$pid" =~ ^[0-9]+$ && -r "/proc/$pid/cmdline" ]] || return 1
  cmd="$(tr '\0' ' ' < "/proc/$pid/cmdline")"
  [[ "$cmd" == *"$BIN"* && "$cmd" == *"--port $PORT"* ]]
}

case "$ACTION" in
  status)
    if curl -fsS --max-time 2 "http://127.0.0.1:$PORT/health" >/dev/null; then
      printf 'candidate_status=healthy port=127.0.0.1:%s\n' "$PORT"
    else
      printf 'candidate_status=stopped port=127.0.0.1:%s\n' "$PORT"
      exit 1
    fi
    ;;
  stop)
    if [[ -f "$PIDFILE" ]]; then
      pid="$(cat "$PIDFILE")"
      if is_candidate_pid "$pid"; then
        kill -TERM "$pid"
        for _ in $(seq 1 50); do
          is_candidate_pid "$pid" || break
          sleep 0.2
        done
        is_candidate_pid "$pid" && { echo 'candidate_stop=timeout'; exit 1; }
        echo "candidate_stopped_pid=$pid"
      else
        echo 'candidate_pid_not_running_or_not_owned=true'
      fi
      rm -f "$PIDFILE"
    else
      echo 'candidate_pid_missing=true'
    fi
    ;;
  start)
    [[ -f "$STAGED" ]] || { echo 'staged_candidate_binary_missing'; exit 1; }
    [[ "$(sha256sum "$STAGED" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || { echo 'candidate_binary_checksum_mismatch'; exit 1; }
    [[ -f "$HOME/.nomad_env" ]] && source "$HOME/.nomad_env"
    NOMAD_HOME="${NOMAD_HOME:-$HOME/nomad-m2b}"
    MODEL_DIR="$NOMAD_HOME/data/models"
    case "$MODEL_KIND" in
      qwen25) MODEL="$MODEL_DIR/qwen2.5-1.5b-instruct-q4_k_m.gguf"; MODE=chat ;;
      qwen3) MODEL="$MODEL_DIR/Qwen3-1.7B-Q4_K_M.gguf"; MODE=chat ;;
      embedding) MODEL="$MODEL_DIR/nomic-embed-text-v1.5.Q4_K_M.gguf"; MODE=embedding ;;
      *) echo 'model_kind_must_be_qwen25_qwen3_or_embedding'; exit 2 ;;
    esac
    [[ -s "$MODEL" ]] || { echo 'requested_existing_model_missing'; exit 1; }
    MODEL_ID="$(basename "$MODEL")"
    [[ "$THREADS" =~ ^[1-8]$ && "$THREADS_BATCH" =~ ^[1-8]$ ]] || { echo 'thread_counts_must_be_1_to_8'; exit 2; }
    mkdir -p "$CANDIDATE"
    cp "$STAGED" "$BIN.new"
    chmod 700 "$BIN.new"
    mv -f "$BIN.new" "$BIN"
    [[ "$(sha256sum "$BIN" | cut -d' ' -f1)" == "$EXPECTED_SHA" ]] || { echo 'private_candidate_copy_checksum_mismatch'; exit 1; }
    if [[ -f "$PIDFILE" ]]; then
      pid="$(cat "$PIDFILE")"
      if is_candidate_pid "$pid"; then echo "candidate_already_running_pid=$pid"; exit 1; fi
      rm -f "$PIDFILE"
    fi
    curl -fsS --max-time 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && { echo 'candidate_port_already_in_use'; exit 1; }
    if curl -fsS --max-time 2 http://127.0.0.1:8080/api/ollama/runtime-status | grep -q '"running":true'; then
      echo 'managed_OFFGRID_inference_is_running; stop_managed_inference_before_candidate_test'
      exit 1
    fi
    : > "$LOG"
    if [[ "$MODE" == embedding ]]; then
      nohup "$BIN" --model "$MODEL" --embedding --pooling mean \
        --host 127.0.0.1 --port "$PORT" --ctx-size 512 --threads "$THREADS" \
        --threads-batch "$THREADS_BATCH" --batch-size 512 --ubatch-size 512 --parallel 1 \
        --alias "$MODEL_ID" --n-gpu-layers 0 --no-webui --no-context-shift --perf >"$LOG" 2>&1 </dev/null &
    else
      nohup "$BIN" --model "$MODEL" --host 127.0.0.1 --port "$PORT" \
        --ctx-size 512 --threads "$THREADS" --threads-batch "$THREADS_BATCH" --batch-size 512 \
        --ubatch-size 512 --parallel 1 --alias "$MODEL_ID" --n-gpu-layers 0 --no-webui --no-context-shift --perf \
        >"$LOG" 2>&1 </dev/null &
    fi
    pid=$!
    echo "$pid" > "$PIDFILE"
    printf 'candidate_started_pid=%s model=%s port=127.0.0.1:%s threads=%s batch_threads=%s batch=512 ubatch=512 mmap=default\n' "$pid" "$MODEL_KIND" "$PORT" "$THREADS" "$THREADS_BATCH"
    ;;
  *) echo 'usage: run-android-llama-candidate.sh {start qwen25|start qwen3|start embedding|status|stop}'; exit 2 ;;
esac
