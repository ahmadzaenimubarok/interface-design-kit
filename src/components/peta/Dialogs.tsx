import { ArrowRight, FilePlus2, Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { nowLabel } from "@/lib/peta/store";
import { CRITICALITIES, DEP_TYPES, type Criticality, type DepType } from "@/lib/peta/types";
import { usePeta } from "./context";

export function ConnectDialog() {
  const { state, dispatch, feature, connection, changeConnectionTarget, cancelConnection } =
    usePeta();
  const [type, setType] = useState<DepType>("DATA");
  const [criticality, setCriticality] = useState<Criticality>("Medium");
  const [trigger, setTrigger] = useState("");
  const [condition, setCondition] = useState("");
  const [expected, setExpected] = useState("");

  const source = connection && feature(connection.sourceId);
  const target = connection?.targetId ? feature(connection.targetId) : undefined;
  if (!source || !target) return null;

  const identical = state.deps.some(
    (d) => d.active && d.sourceId === source.id && d.targetId === target.id && d.type === type,
  );
  const error =
    source.id === target.id
      ? "Sumber dan target harus fitur yang berbeda."
      : identical
        ? "Relasi yang sama sudah ada."
        : null;
  const valid = expected.trim() !== "" && !error;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) cancelConnection();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Hubungkan fitur</DialogTitle>
          <DialogDescription>
            Arah relasi: dari sumber perubahan ke fitur yang dipengaruhi. Redirect atau navigasi
            biasa bukan dependency.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            dispatch({
              type: "addDep",
              at: nowLabel(),
              dep: {
                sourceId: source.id,
                targetId: target.id,
                type,
                criticality,
                trigger: trigger.trim(),
                condition: condition.trim(),
                conditionKnown: true,
                expected: expected.trim(),
              },
            });
            cancelConnection();
          }}
        >
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-lg bg-muted p-3 text-sm">
            <p className="wrap-anywhere">
              <span className="block text-xs text-muted-foreground">Sumber perubahan</span>
              <strong>{source.name}</strong>
            </p>
            <ArrowRight aria-hidden className="size-4 text-muted-foreground" />
            <p className="wrap-anywhere">
              <span className="block text-xs text-muted-foreground">Target yang dipengaruhi</span>
              <strong>{target.name}</strong>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="dep-type">Tipe</Label>
              <Select value={type} onValueChange={(v) => setType(v as DepType)}>
                <SelectTrigger id="dep-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEP_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dep-crit">Criticality</Label>
              <Select value={criticality} onValueChange={(v) => setCriticality(v as Criticality)}>
                <SelectTrigger id="dep-crit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CRITICALITIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dep-trigger">Trigger</Label>
            <Input
              id="dep-trigger"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="Mis. pembatalan poin berhasil"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dep-condition">Kondisi</Label>
            <Input
              id="dep-condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              placeholder="Mis. pertandingan berlangsung"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dep-expected">Ekspektasi</Label>
            <Textarea
              id="dep-expected"
              rows={2}
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="Perilaku yang diharapkan pada fitur target"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-fail">
              {error}
            </p>
          )}
          <DialogFooter className="flex-row flex-wrap sm:items-center">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 sm:mr-auto"
              onClick={changeConnectionTarget}
            >
              Ganti target
            </Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={cancelConnection}>
              Batal
            </Button>
            <Button type="submit" className="min-h-11" disabled={!valid}>
              Simpan relasi
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PageDialog() {
  const { dispatch } = usePeta();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [route, setRoute] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label="Tambah halaman">
          <FilePlus2 />
          <span className="hidden lg:inline">Halaman</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Tambah halaman</DialogTitle>
          <DialogDescription>
            Halaman adalah wadah fitur, bukan sumber dependency.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            dispatch({ type: "addPage", name: name.trim(), route: route.trim() || "/" });
            setName("");
            setRoute("");
            setOpen(false);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="page-name">Nama halaman</Label>
            <Input
              id="page-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Jadwal pertandingan"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="page-route">Route</Label>
            <Input
              id="page-route"
              value={route}
              onChange={(e) => setRoute(e.target.value)}
              placeholder="/jadwal"
              className="font-mono"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim()}>
              Tambah
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RunDialog({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = usePeta();
  const [open, setOpen] = useState(false);
  const [build, setBuild] = useState("");
  const [environment, setEnvironment] = useState("Staging");
  const revision = state.revisions[state.revisions.length - 1]?.revision ?? 1;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Mulai run baru</DialogTitle>
          <DialogDescription>
            Semua fitur kembali Belum diuji pada run baru. Riwayat run sebelumnya tetap tersimpan.
            Run memakai graph revisi {revision}.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!build.trim()) return;
            dispatch({ type: "startRun", build: build.trim(), environment, at: nowLabel() });
            setBuild("");
            setOpen(false);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="run-build">Versi build</Label>
            <Input
              id="run-build"
              value={build}
              onChange={(e) => setBuild(e.target.value)}
              placeholder="1.4.3"
              className="font-mono"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="run-env">Environment</Label>
            <Select value={environment} onValueChange={setEnvironment}>
              <SelectTrigger id="run-env">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["Development", "Staging", "Production"].map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!build.trim()}>
              <Play /> Mulai run
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
