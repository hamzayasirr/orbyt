import type { Metadata } from "next";
import { APP_CONFIG } from "@/config/app";
import { AppShell } from "@/components/layout/AppShell";
import { BlockchainProvider } from "@/components/providers/BlockchainProvider";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { nunito, outfit } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${APP_CONFIG.name} · Decentralized Social on Avalanche`,
    template: `%s · ${APP_CONFIG.name}`,
  },
  description: APP_CONFIG.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${outfit.variable} ${nunito.variable} dark h-full`}
    >
      <body className="min-h-full bg-background text-foreground antialiased">
        <MotionProvider>
          <TooltipProvider delayDuration={200}>
            <BlockchainProvider>
              <AppShell>{children}</AppShell>
            </BlockchainProvider>
          </TooltipProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
