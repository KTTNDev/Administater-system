import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, Kanit, Mali } from "next/font/google";
import "./globals.css";
import "./system-theme.css";
import "./workspace-tokens.css";
import "./workspace-polish.css";
import "./notion-workspace.css";
import "./workspace-comfort.css";
import "./workspace-appearance.css";
import "./minutes-workspace.css";
import "./workspace-calm.css";
import "./workdesk.css";
import "./workspace-illustrations.css";
import "./project-dossier.css";
import "./workspace-craft.css";
import "./body-typography.css";
import "./home-layout.css";
import "./task-tracking.css";
import "./header-appearance.css";
import "./workspace-navigation-controls.css";
import "./workspace-control-deck.css";
import "./home-canvas.css";
import "./task-alerts.css";
import "./settings-sections.css";
import "./phase21-workspace.css";
import "./ui-themes.css";
import { AppDialogProvider } from "@/components/ui/AppDialogProvider";
import { FloatingSyncWidget } from "@/components/FloatingSyncWidget";
import { TwoPcSyncBanner } from "@/components/TwoPcSyncBanner";
import { GlobalSaveShortcutProvider } from "@/lib/save-shortcut";
export const metadata: Metadata = {
  title: 'ทำงาน ทำงาน ทำงาน — ระบบงานสารบรรณและคลังพัสดุ',
  description: 'จัดทำ ตรวจทาน จัดเก็บเอกสารราชการ และบริหารคลังพัสดุ',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      {url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png'},
      {url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png'},
    ],
    apple: [{url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png'}],
  },
  appleWebApp: {
    capable: true,
    title: 'ทำงาน ทำงาน ทำงาน',
    statusBarStyle: 'black-translucent',
  },
};
const uiSansFont = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  variable: "--font-ui-sans",
  display: "swap",
});
const brandDisplayFont = Kanit({
  weight: ["700", "800", "900"],
  style: ["normal", "italic"],
  subsets: ["thai", "latin"],
  variable: "--font-brand-display",
  display: "swap",
});
const handwritingFont = Mali({
  weight: ["400", "500", "600"],
  subsets: ["thai", "latin"],
  variable: "--font-handwriting",
  display: "swap",
});
const THEME_INIT_SCRIPT = `(function(){try{var k=localStorage.getItem('sarabun:ui-theme')||'supabase-light';var ok={ 'supabase-light':1,'supabase-dark':1,'supabase-hybrid':1,'royal-navy':1,'warm-sage':1,'obsidian-classic':1 };if(!ok[k])k='supabase-light';document.documentElement.dataset.uiTheme=k;if(k==='supabase-dark')document.documentElement.dataset.theme='dark';else delete document.documentElement.dataset.theme;}catch(e){document.documentElement.dataset.uiTheme='supabase-light';}})();`;
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="th" data-ui-theme="supabase-light" suppressHydrationWarning className={`${uiSansFont.variable} ${brandDisplayFont.variable} ${handwritingFont.variable}`}><head><script dangerouslySetInnerHTML={{__html: THEME_INIT_SCRIPT}} /></head><body>{children}<GlobalSaveShortcutProvider /><TwoPcSyncBanner /><FloatingSyncWidget /><AppDialogProvider /></body></html>;}
