export type LlamaPerformance = {
  promptTokens: number | null
  promptTokensPerSecond: number | null
  generatedTokens: number | null
  generationTokensPerSecond: number | null
}

/** Parse llama.cpp's human-readable per-request perf summaries without inventing missing data. */
export function parseLlamaPerformance(logs: string): LlamaPerformance {
  const prompt = [...logs.matchAll(/prompt eval time\s*=\s*[\d.]+\s*ms\s*\/\s*(\d+)\s*tokens\s*\([^)]*?([\d.]+)\s*tokens per second/gi)].at(-1)
  // llama.cpp 1.1.x reports generated tokens as "runs"; current server releases
  // report the same count as "tokens". Accept both without inferring missing data.
  const generation = [...logs.matchAll(/(?:^|\n)eval time\s*=\s*[\d.]+\s*ms\s*\/\s*(\d+)\s*(?:runs?|tokens)\s*\([^)]*?([\d.]+)\s*tokens per second/gi)].at(-1)
  return {
    promptTokens: prompt ? Number(prompt[1]) : null,
    promptTokensPerSecond: prompt ? Number(prompt[2]) : null,
    generatedTokens: generation ? Number(generation[1]) : null,
    generationTokensPerSecond: generation ? Number(generation[2]) : null,
  }
}
