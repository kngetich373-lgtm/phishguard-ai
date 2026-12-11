import { Card } from "../ui";

function Pulse({ className = "" }) {
  return <div className={`animate-pulse rounded-lg bg-surface ${className}`} />;
}

export default function UrlScanSkeleton() {
  return (
    <Card className="mt-5 p-5 sm:p-7" aria-label="Scanning URL" role="status">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-sage-soft">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest/20 border-t-forest" />
        </span>
        <div className="flex-1">
          <Pulse className="h-4 w-36" />
          <Pulse className="mt-2 h-3 w-56 max-w-full" />
        </div>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-[180px_1fr]">
        <Pulse className="mx-auto h-32 w-32 rounded-full" />
        <div className="space-y-3">
          <Pulse className="h-5 w-28" />
          <Pulse className="h-3 w-full" />
          <Pulse className="h-3 w-5/6" />
          <Pulse className="h-20 w-full" />
        </div>
      </div>
      <p className="mt-5 text-center text-xs text-ink/45">Checking URL structure, reputation signals and available threat indicators…</p>
    </Card>
  );
}
