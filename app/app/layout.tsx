import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import styles from "./mobile.module.css";
export const metadata: Metadata = {
  title: "知行 · 随身书房",
  description: "读一篇短文，随手记下问题，回看自己的判断。",
  manifest: "/mobile/manifest.webmanifest",
  icons: { apple: [{ url: "/mobile/icon-180.png", sizes: "180x180" }] },
  appleWebApp: { capable: true, title: "知行", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f8f7f2",
};
export default function Layout({ children }: { children: ReactNode }) {
  return <div className={styles.phone}>{children}</div>;
}
