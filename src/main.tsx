import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Workspace } from "./Workspace";
import { Toaster } from "@/components/ui/sonner";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import "./styles.css";

const primary =
  "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90";
const secondary =
  "inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent";

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Halaman tidak ditemukan</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Halaman yang Anda cari tidak ada atau sudah dipindahkan.
        </p>
        <div className="mt-6">
          <a href="/" className={primary}>
            Ke beranda
          </a>
        </div>
      </div>
    </div>
  );
}

class AppBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    reportLovableError(error, { boundary: "static_app_boundary" });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Halaman gagal dimuat
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Terjadi kesalahan. Coba muat ulang atau kembali ke beranda.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ failed: false })}
              className={primary}
            >
              Coba lagi
            </button>
            <a href="/" className={secondary}>
              Ke beranda
            </a>
          </div>
        </div>
      </div>
    );
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing app root");
createRoot(root).render(
  <AppBoundary>
    {window.location.pathname === "/" ? <Workspace /> : <NotFound />}
    <Toaster position="bottom-center" />
  </AppBoundary>,
);
