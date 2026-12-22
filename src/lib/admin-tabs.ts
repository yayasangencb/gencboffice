import { lazy, type ComponentType } from "react";
import { useRouterState } from "@tanstack/react-router";

type Loader = () => Promise<{ default: ComponentType }>;

/** Isi /admin#… Setiap tab adalah berkas terpisah yang baru diunduh saat diperlukan. */
const TABS = {
  dashboard: { title: "Dashboard", load: () => import("@/pages/dashboard") },
  kalender: { title: "Kalender", load: () => import("@/pages/kalender") },
  rapat: { title: "Daftar Rapat", load: () => import("@/pages/rapat") },
  undangan: { title: "Undangan Saya", load: () => import("@/pages/undangan") },
  qr: { title: "Scan Kehadiran", load: () => import("@/pages/qr"), admin: true },
  tugas: { title: "Tugas Saya", load: () => import("@/pages/tugas") },
  riwayat: { title: "Riwayat Kehadiran", load: () => import("@/pages/riwayat") },
  arsip: { title: "Arsip Surat", load: () => import("@/pages/arsip") },
  pengurus: { title: "Pengurus", load: () => import("@/pages/pengurus"), admin: true },
  laporan: { title: "Laporan", load: () => import("@/pages/laporan"), admin: true },
  wa: { title: "Koneksi WhatsApp", load: () => import("@/pages/wa"), admin: true },
  pengaturan: { title: "Pengaturan", load: () => import("@/pages/pengaturan"), admin: true },
} satisfies Record<string, { title: string; load: Loader; admin?: boolean }>;

export type AdminTab = keyof typeof TABS;

export const TAB_KEYS = Object.keys(TABS) as AdminTab[];
export const tabInfo = (t: AdminTab): { title: string; load: Loader; admin?: boolean } => TABS[t];

export const TAB_PAGES = Object.fromEntries(
  TAB_KEYS.map((k) => [k, lazy(tabInfo(k).load)]),
) as unknown as Record<AdminTab, ComponentType>;

export function useAdminTab(): AdminTab {
  const hash = useRouterState({ select: (s) => s.location.hash });
  return TAB_KEYS.includes(hash as AdminTab) ? (hash as AdminTab) : "dashboard";
}

// Gagal memuat di muka tidak perlu dilaporkan: tab akan mencobanya lagi saat dibuka.
export const preloadTab = (t: AdminTab) =>
  void tabInfo(t)
    .load()
    .catch(() => undefined);

/** Pemindai QR membawa pustaka besar, jadi hanya dimuat bila menunya disentuh. */
export const preloadCommonTabs = (isAdmin: boolean) =>
  TAB_KEYS.filter((t) => t !== "qr" && (isAdmin || !tabInfo(t).admin)).forEach(preloadTab);
