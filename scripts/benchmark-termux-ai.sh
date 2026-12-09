#!/data/data/com.termux/files/usr/bin/bash
# Physical Termux benchmark only. Models and logs stay outside NOMAD_HOME.
# Prerequisite model files are documented in MILESTONE_4A_AI_COMPATIBILITY.md.
set -uo pipefail

BENCH_HOME="$HOME/nomad-ai-benchmark"
MODEL_DIR="$BENCH_HOME/models"
OUT_DIR="/sdcard/Download/nomad-ai-benchmark-results"
mkdir -p "$BENCH_HOME" "$OUT_DIR"
LOG_FILE="$OUT_DIR/llama-benchmark-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG_FILE") 2>&1
ACTIVE_PID=""

cleanup() {
  if [ -n "$ACTIVE_PID" ]; then
    kill "$ACTIVE_PID" 2>/dev/null || true
    wait "$ACTIVE_PID" 2>/dev/null || true
    ACTIVE_PID=""
  fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

for model in qwen05-q4km.gguf qwen15-q4km.gguf qwen30-q4km.gguf nomic-embed-q4km.gguf; do
  if [ ! -s "$MODEL_DIR/$model" ]; then
    echo "missing_model=$MODEL_DIR/$model"
    exit 2
  fi
done

echo "started=$(date -Iseconds)"
echo "nomad_home=${NOMAD_HOME:-unset} (not read or modified)"
echo "memory_available_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
echo "disk=$(df -k "$BENCH_HOME" | tail -n 1)"
echo "llama_server=$(llama-server --version 2>&1 | head -n 2 | tr '\n' ';')"

cat > "$BENCH_HOME/stream.mjs" <<'JS'
import { performance } from 'node:perf_hooks'
const port = Number(process.env.BENCH_PORT)
const start = performance.now()
const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'local', messages: [{ role: 'user', content: 'Hi.' }], temperature: 0, max_tokens: 12, stream: true }),
  signal: AbortSignal.timeout(120000),
})
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`)
let firstToken = null
let tokens = 0
let text = ''
let pending = ''
const decoder = new TextDecoder()
for await (const chunk of response.body) {
  pending += decoder.decode(chunk, { stream: true })
  const lines = pending.split('\n')
  pending = lines.pop() || ''
  for (const line of lines) {
    if (!line.startsWith('data: ')) continue
    try {
      const event = JSON.parse(line.slice(6))
      const content = event.choices?.[0]?.delta?.content || ''
      if (content) {
        if (firstToken === null) firstToken = performance.now()
        tokens += 1
        text += content
      }
    } catch {}
  }
}
const end = performance.now()
console.log(JSON.stringify({ status: response.status, ttft_ms: firstToken === null ? null : +(firstToken - start).toFixed(1), total_ms: +(end - start).toFixed(1), content_deltas: tokens, text }))
JS

run_model() {
  local name="$1" file="$2" context="$3" port=18180
  local available_before start ready=0
  available_before=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
  start=$SECONDS
  llama-server -m "$file" -c "$context" -t 2 -tb 2 -np 1 --host 127.0.0.1 --port "$port" --no-webui --perf > "$OUT_DIR/$name-server.log" 2>&1 &
  ACTIVE_PID=$!
  echo "model_start=$name pid=$ACTIVE_PID bytes=$(stat -c %s "$file") context=$context threads=2 bind=127.0.0.1:$port"
  for _ in $(seq 1 180); do
    if curl -fsS "http://127.0.0.1:$port/health" >/dev/null 2>&1; then ready=1; break; fi
    if ! kill -0 "$ACTIVE_PID" 2>/dev/null; then break; fi
    sleep 1
  done
  if [ "$ready" != 1 ]; then
    echo "model_load_failed=$name"
    tail -n 40 "$OUT_DIR/$name-server.log"
    cleanup
    return 1
  fi
  echo "model_ready=$name load_seconds=$((SECONDS - start)) idle_rss_kb=$(awk '/VmRSS/ {print $2}' "/proc/$ACTIVE_PID/status") peak_rss_kb=$(awk '/VmHWM/ {print $2}' "/proc/$ACTIVE_PID/status") available_before_kb=$available_before available_loaded_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
  top -b -n 60 -d 1 -p "$ACTIVE_PID" > "$OUT_DIR/$name-top.log" 2>&1 &
  local top_pid=$!
  BENCH_PORT="$port" node "$BENCH_HOME/stream.mjs" || echo "request_failed=$name"
  kill "$top_pid" 2>/dev/null || true
  wait "$top_pid" 2>/dev/null || true
  echo "llama_performance=$name"
  grep -E 'prompt eval time|eval time' "$OUT_DIR/$name-server.log" | tail -n 4 || true
  curl -fsS http://127.0.0.1:8080/api/health >/dev/null && echo command_center_during=200 || echo command_center_during=failed
  curl -fsS http://127.0.0.1:8081/ >/dev/null && echo kiwix_during=200 || echo kiwix_during=failed
  cleanup
  sleep 2
  echo "model_unloaded=$name available_after_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
}

run_context() {
  local context="$1" port=18180 before start ready=0
  before=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
  start=$SECONDS
  llama-server -m "$MODEL_DIR/qwen05-q4km.gguf" -c "$context" -t 2 -np 1 --host 127.0.0.1 --port "$port" --no-webui > "$OUT_DIR/context-$context-server.log" 2>&1 &
  ACTIVE_PID=$!
  for _ in $(seq 1 90); do
    if curl -fsS "http://127.0.0.1:$port/health" >/dev/null 2>&1; then ready=1; break; fi
    if ! kill -0 "$ACTIVE_PID" 2>/dev/null; then break; fi
    sleep 1
  done
  if [ "$ready" = 1 ]; then
    echo "context=$context load_seconds=$((SECONDS - start)) idle_rss_kb=$(awk '/VmRSS/ {print $2}' "/proc/$ACTIVE_PID/status") peak_rss_kb=$(awk '/VmHWM/ {print $2}' "/proc/$ACTIVE_PID/status") available_before_kb=$before available_loaded_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
  else
    echo "context_load_failed=$context"
  fi
  cleanup
  sleep 2
  echo "context_unloaded=$context available_after_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
}

run_context 512
run_context 2048
run_model qwen05 "$MODEL_DIR/qwen05-q4km.gguf" 512 || true
run_model qwen15 "$MODEL_DIR/qwen15-q4km.gguf" 512 || true
run_model qwen30 "$MODEL_DIR/qwen30-q4km.gguf" 512 || true

EMBED_PORT=18181
EMBED_BEFORE=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
EMBED_START=$SECONDS
llama-server -m "$MODEL_DIR/nomic-embed-q4km.gguf" --embedding --pooling mean -c 512 -t 2 --host 127.0.0.1 --port "$EMBED_PORT" --no-webui --perf > "$OUT_DIR/embedding-server.log" 2>&1 &
ACTIVE_PID=$!
EMBED_READY=0
for _ in $(seq 1 120); do
  if curl -fsS "http://127.0.0.1:$EMBED_PORT/health" >/dev/null 2>&1; then EMBED_READY=1; break; fi
  if ! kill -0 "$ACTIVE_PID" 2>/dev/null; then break; fi
  sleep 1
done
if [ "$EMBED_READY" = 1 ]; then
  echo "embedding_ready load_seconds=$((SECONDS - EMBED_START)) bytes=$(stat -c %s "$MODEL_DIR/nomic-embed-q4km.gguf") rss_kb=$(awk '/VmRSS/ {print $2}' "/proc/$ACTIVE_PID/status") available_before_kb=$EMBED_BEFORE available_loaded_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
  curl -fsS -X POST "http://127.0.0.1:$EMBED_PORT/v1/embeddings" -H 'content-type: application/json' -d '{"model":"nomic-embed","input":["search_query: local offline inference benchmark"]}' > "$OUT_DIR/embedding-response.json" && node -e 'const x=require(process.argv[1]); console.log(JSON.stringify({embedding_count:x.data?.length,dimension:x.data?.[0]?.embedding?.length,model:x.model}))' "$OUT_DIR/embedding-response.json"
else
  echo embedding_load_failed=1
  tail -n 40 "$OUT_DIR/embedding-server.log"
fi
cleanup
echo "finished=$(date -Iseconds) memory_available_kb=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)"
echo "result_log=$LOG_FILE"
