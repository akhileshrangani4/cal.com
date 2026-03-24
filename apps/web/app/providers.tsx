"use client";

import { TrpcProvider } from "app/_trpc/trpc-provider";
import { SessionProvider } from "next-auth/react";
import CacheProvider from "react-inlinesvg/provider";
import { ToastProvider } from "@coss/ui/components/toast";
import { TamboProvider } from "@tambo-ai/react";

import { WebPushProvider } from "@calcom/web/modules/notifications/components/WebPushContext";
import { NotificationSoundHandler } from "@calcom/web/components/notification-sound-handler";

import useIsBookingPage from "@lib/hooks/useIsBookingPage";
import { components } from "@lib/tambo";

import { GeoProvider } from "./GeoContext";

type ProvidersProps = {
  isEmbed: boolean;
  children: React.ReactNode;
  nonce: string | undefined;
  country: string;
};
export function Providers({ isEmbed, children, country }: ProvidersProps) {
  const isBookingPage = useIsBookingPage();

  return (
    <TamboProvider
      apiKey={process.env.NEXT_PUBLIC_TAMBO_API_KEY}
      userKey="calcom-demo-user"
      components={components}
      contextHelpers={{
        currentPage: () => ({
          url: typeof window !== "undefined" ? window.location.pathname : "",
          title: typeof document !== "undefined" ? document.title : "",
        }),
        currentTime: () => ({
          time: new Date().toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      }}>
      <GeoProvider country={country}>
        <SessionProvider>
          <TrpcProvider>
            <ToastProvider position="bottom-center">
              {!isEmbed && !isBookingPage && <NotificationSoundHandler />}
              {/* @ts-expect-error FIXME remove this comment when upgrading typescript to v5 */}
              <CacheProvider>
                <WebPushProvider>{children}</WebPushProvider>
              </CacheProvider>
            </ToastProvider>
          </TrpcProvider>
        </SessionProvider>
      </GeoProvider>
    </TamboProvider>
  );
}
