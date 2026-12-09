"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, ShieldCheck, LogOut, Menu } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const TITLE_MAP: Record<string, string> = {
  "/dashboard": "Executive Overview",
  "/tenants": "Tenant 360 Directory",
  "/plans": "Plan & Feature Matrix",
  "/pos-credentials": "POS Mobile Credentials",
  "/payment-gateway": "Payment Gateway",
  "/backups": "Database Backups & Snapshot",
  "/cms": "Landing Page CMS",
  "/campaigns": "In-App Campaigns & Ads",
  "/audit-logs": "Audit Trail Logs",
};

export function Header({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  const currentTitle =
    TITLE_MAP[pathname] ||
    (pathname.startsWith("/tenants/") ? "Detail Tenant 360" : "Console");

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Berhasil keluar");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Gagal keluar");
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Buka navigasi"
        className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-fg-muted transition-colors hover:bg-bg-muted hover:text-fg md:hidden"
      >
        <Menu className="size-4" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="hidden shrink-0 font-medium text-fg-subtle sm:inline">
            Landlord
          </span>
          <ChevronRight className="hidden size-3.5 shrink-0 text-border-strong sm:block" />
          <span className="truncate text-[13px] font-semibold tracking-tight text-fg">
            {currentTitle}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full border border-[#D1FAE5] bg-[#ECFDF5] px-2.5 py-1 text-[10px] font-semibold text-[#047857] lg:inline-flex">
          <span className="size-1.5 rounded-full bg-[#10B981]" />
          Core API
        </span>

        <Badge tone="info" icon={ShieldCheck} className="sm:hidden">
          Landlord
        </Badge>
        <Badge
          tone="info"
          icon={ShieldCheck}
          className="hidden sm:inline-flex"
        >
          Superadmin / Landlord
        </Badge>

        <Button
          type="button"
          variant="neutral"
          size="sm"
          onClick={handleLogout}
          aria-label="Logout"
          className="min-w-0"
        >
          <LogOut className="size-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </Button>
      </div>
    </header>
  );
}
