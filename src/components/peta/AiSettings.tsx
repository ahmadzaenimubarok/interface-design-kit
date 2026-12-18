import { useEffect, useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getAiSettings, saveAiSettings, testAiSettings, type AiSettings } from "@/lib/peta/ai-api";

export function AiSettingsDialog({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<AiSettings | null>(null);
  const [form, setForm] = useState<AiSettings | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    getAiSettings(controller.signal)
      .then((settings) => {
        if (!controller.signal.aborted) {
          setSaved(settings);
          setForm(settings);
        }
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Pengaturan tidak dapat dimuat.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [open, attempt]);

  const edit = <K extends keyof AiSettings>(field: K, value: AiSettings[K]) => {
    setForm((previous) => (previous ? { ...previous, [field]: value } : null));
    setNote("");
    setError("");
  };
  const dirty = apiKey !== "" || JSON.stringify(saved) !== JSON.stringify(form);
  const submit = async (action: "save" | "test") => {
    if (!form || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (action === "save") {
        const {
          provider,
          model,
          accountId,
          endpoint,
          temperature,
          maxTokens,
          language,
          dailyLimit,
        } = form;
        const value = await saveAiSettings({
          provider,
          model,
          accountId,
          endpoint,
          temperature,
          maxTokens,
          language,
          dailyLimit,
          apiKey,
        });
        setSaved(value);
        setForm(value);
        setApiKey("");
        setNote("Pengaturan AI tersimpan.");
      } else {
        await testAiSettings();
        setNote("Provider berhasil merespons.");
      }
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message
          : "Tidak dapat menghubungi layanan AI.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && busy && form) return;
        setOpen(next);
        setApiKey("");
        setNote("");
        setError("");
        if (!next) {
          setForm(null);
          setSaved(null);
          setBusy(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          type="button"
          className="min-h-11 min-w-11 px-2 text-muted-foreground"
          aria-label="Pengaturan AI"
          title="Pengaturan AI"
          disabled={disabled}
        >
          <Settings2 aria-hidden />
          <span className="hidden xl:inline">Pengaturan AI</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle>Pengaturan AI</DialogTitle>
          <DialogDescription>
            Atur provider untuk pencarian fitur. API key disimpan di server dan tidak ditampilkan
            kembali.
          </DialogDescription>
        </DialogHeader>
        {form ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit("save");
            }}
          >
            <fieldset disabled={busy} className="grid min-w-0 gap-3">
              <label className="grid gap-1.5 text-sm font-semibold">
                Provider
                <select
                  value={form.provider}
                  onChange={(event) =>
                    edit("provider", event.target.value as AiSettings["provider"])
                  }
                  className="min-h-11 rounded-md border border-input bg-background px-3 text-sm font-normal focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="cloudflare">Cloudflare Workers AI</option>
                  <option value="openai">OpenAI-compatible</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                Model
                <Input
                  required
                  value={form.model}
                  maxLength={160}
                  onChange={(e) => edit("model", e.target.value)}
                  className="min-h-11 font-normal"
                  spellCheck={false}
                />
              </label>
              {form.provider === "cloudflare" ? (
                <label className="grid gap-1.5 text-sm font-semibold">
                  Account ID
                  <Input
                    required
                    value={form.accountId}
                    pattern="[a-f0-9]{32}"
                    maxLength={32}
                    onChange={(e) => edit("accountId", e.target.value)}
                    className="min-h-11 font-normal"
                    spellCheck={false}
                  />
                </label>
              ) : (
                <label className="grid gap-1.5 text-sm font-semibold">
                  Base URL
                  <Input
                    required
                    type="url"
                    placeholder="https://provider.example/v1"
                    value={form.endpoint}
                    onChange={(e) => edit("endpoint", e.target.value)}
                    className="min-h-11 font-normal"
                    spellCheck={false}
                  />
                  <span className="text-xs font-normal text-muted-foreground">
                    Gunakan HTTPS dan host yang diizinkan admin server.
                  </span>
                </label>
              )}
              <label className="grid gap-1.5 text-sm font-semibold">
                API key
                <Input
                  type="password"
                  autoComplete="new-password"
                  maxLength={1024}
                  required={!form.keyMask}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setNote("");
                    setError("");
                  }}
                  placeholder={form.keyMask ? `Tersimpan ${form.keyMask}` : "Masukkan API key"}
                  className="min-h-11 font-normal"
                />
                {form.keyMask && (
                  <span className="text-xs font-normal text-muted-foreground">
                    Kosongkan untuk mempertahankan key. Masukkan key baru jika tujuan provider
                    berubah.
                  </span>
                )}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Temperature
                  <Input
                    type="number"
                    min={0}
                    max={2}
                    step="any"
                    required
                    value={Number.isNaN(form.temperature) ? "" : form.temperature}
                    onChange={(e) => edit("temperature", e.target.valueAsNumber)}
                    className="min-h-11 font-normal"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Maks. token
                  <Input
                    type="number"
                    min={256}
                    max={4096}
                    required
                    value={Number.isNaN(form.maxTokens) ? "" : form.maxTokens}
                    onChange={(e) => edit("maxTokens", e.target.valueAsNumber)}
                    className="min-h-11 font-normal"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Bahasa jawaban
                  <Input
                    required
                    maxLength={40}
                    value={form.language}
                    onChange={(e) => edit("language", e.target.value)}
                    className="min-h-11 font-normal"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Kuota per hari
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    required
                    value={Number.isNaN(form.dailyLimit) ? "" : form.dailyLimit}
                    onChange={(e) => edit("dailyLimit", e.target.valueAsNumber)}
                    className="min-h-11 font-normal"
                  />
                </label>
              </div>
            </fieldset>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={busy || dirty || !saved?.ready}
                onClick={() => void submit("test")}
              >
                Tes koneksi
              </Button>
              <Button type="submit" className="min-h-11" disabled={busy || !dirty}>
                Simpan
              </Button>
            </div>
            {busy && (
              <p role="status" className="text-sm text-muted-foreground">
                Memproses pengaturan AI…
              </p>
            )}
          </form>
        ) : busy ? (
          <p role="status" className="text-sm text-muted-foreground">
            Memuat pengaturan…
          </p>
        ) : (
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Coba lagi
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-fail">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="text-sm text-pass">
            {note}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
