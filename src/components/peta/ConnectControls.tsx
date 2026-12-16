import { Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePeta } from "./context";

export function ConnectButton({
  id,
  className,
  iconOnly,
  style,
}: {
  id: string;
  className?: string;
  iconOnly?: boolean;
  style?: CSSProperties;
}) {
  const { feature, startConnection } = usePeta();
  return (
    <Button
      type="button"
      data-nopan
      size={iconOnly ? "icon" : "default"}
      className={cn("min-h-11 min-w-11", className)}
      style={style}
      aria-label={`Hubungkan dari ${feature(id)?.name ?? id}`}
      title="Hubungkan fitur"
      onClick={() => startConnection(id)}
    >
      <Plus aria-hidden />
      {!iconOnly && "Hubungkan"}
    </Button>
  );
}

function focusPicker(node: HTMLDivElement | null) {
  if (node)
    requestAnimationFrame(() => {
      if (node.isConnected && node.getClientRects().length) node.focus({ preventScroll: true });
    });
}

export function ConnectHint({ className }: { className?: string }) {
  const { connection, feature, cancelConnection } = usePeta();
  if (!connection || connection.targetId !== null) return null;
  return (
    <div
      data-nopan
      ref={focusPicker}
      tabIndex={-1}
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border border-primary/35 bg-accent p-2 pl-3 shadow-(--shadow-node)",
        className,
      )}
    >
      <p role="status" className="min-w-0 text-sm">
        <strong className="block">Pilih kartu yang dipengaruhi</strong>
        <span className="block truncate text-xs text-muted-foreground">
          Sumber: {feature(connection.sourceId)?.name}
        </span>
      </p>
      <Button type="button" variant="outline" className="min-h-11" onClick={cancelConnection}>
        Batal
      </Button>
    </div>
  );
}
