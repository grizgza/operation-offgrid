const ProgressBar = ({ progress, speed }: { progress: number; speed?: string }) => {
  if (progress >= 100) {
    return (
      <div className="flex items-center justify-between">
        <span className="text-sm text-desert-green">Download complete</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div
        className="relative h-2 w-full overflow-hidden rounded-full bg-border-subtle"
        role="progressbar"
        aria-valuenow={Math.min(100, Math.max(0, progress))}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="absolute left-0 top-0 h-full rounded-full bg-brand-primary transition-[width]"
          style={{ width: `${progress}%` }}
        />
      </div>
      {speed && (
        <div className="mt-1 text-sm text-text-muted">
          Est. Speed: {speed}
        </div>
      )}
    </div>
  )
}

export default ProgressBar
