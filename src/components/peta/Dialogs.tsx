import { FilePlus2, Link2, Play } from "lucide-react";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { nowLabel } from "@/lib/peta/store";
import { CRITICALITIES, DEP_TYPES, type Criticality, type DepType } from "@/lib/peta/types";
import { usePeta } from "./context";

function FeatureSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { state } = usePeta();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}>
        <SelectValue placeholder="Pilih fitur" />
      </SelectTrigger>
      <SelectContent>
        {state.pages.map((p) => (
          <SelectGroup key={p.id}>
            <SelectLabel>{p.name}</SelectLabel>
            {state.features
              .filter((f) => f.pageId === p.id)
              .map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ConnectDialog() {
  const { state, dispatch, selection, select } = usePeta();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [type, setType] = useState<DepType>("DATA");
  const [criticality, setCriticality] = useState<Criticality>("Medium");
  const [trigger, setTrigger] = useState("");
  const [condition, setCondition] = useState("");
  const [expected, setExpected] = useState("");

  const identical = state.deps.some(
    (d) => d.active && d.sourceId === source && d.targetId === target && d.type === type,
  );
  const error =
    source && source === target
      ? "Sumber dan target harus fitur yang berbeda."
      : identical
        ? "Relasi yang sama sudah ada."
        : null;
  const valid = source !== "" && target !== "" && expected.trim() !== "" && !error;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setSource(selection?.kind === "feature" ? selection.id : "");
          setTarget("");
          setTrigger("");
          setCondition("");
          setExpected("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Link2 />
          <span className="hidden sm:inline">Hubungkan fitur</span>
          <span className="sm:hidden">Hubungkan</span>
        </Button>
      </DialogTrigger>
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
                sourceId: source,
                targetId: target,
                type,
                criticality,
                trigger: trigger.trim(),
                condition: condition.trim(),
                conditionKnown: true,
                expected: expected.trim(),
              },
            });
            toast.success("Dependency ditambahkan", { description: "Revisi graph baru tersimpan." });
            select({ kind: "feature", id: source });
            setOpen(false);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="dep-source">Sumber</Label>
              <FeatureSelect id="dep-source" value={source} onChange={setSource} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dep-target">Target</Label>
              <FeatureSelect id="dep-target" value={target} onChange={setTarget} />
            </div>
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
            <Input id="dep-trigger" value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="Mis. pembatalan poin berhasil" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dep-condition">Kondisi</Label>
            <Input id="dep-condition" value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Mis. pertandingan berlangsung" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="dep-expected">Ekspektasi</Label>
            <Textarea id="dep-expected" rows={2} value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Perilaku yang diharapkan pada fitur target" />
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-fail">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={!valid}>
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
          <DialogDescription>Halaman adalah wadah fitur, bukan sumber dependency.</DialogDescription>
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
            <Input id="page-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Jadwal pertandingan" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="page-route">Route</Label>
            <Input id="page-route" value={route} onChange={(e) => setRoute(e.target.value)} placeholder="/jadwal" className="font-mono" />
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
            <Input id="run-build" value={build} onChange={(e) => setBuild(e.target.value)} placeholder="1.4.3" className="font-mono" />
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
