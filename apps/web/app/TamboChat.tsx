"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTambo } from "@tambo-ai/react";
import { MessageThreadPanel } from "@/components/tambo/message-thread-panel";
import { trpc } from "app/_trpc/trpc";
import { registerCalcomTools, setRouter } from "@lib/tambo-tools";
import { TamboPageContext } from "@lib/tambo-interactables";
import { setOnBookingChanged } from "@lib/tambo-components";

export function TamboChat() {
  const { registerTool } = useTambo();
  const utils = trpc.useUtils();
  const router = useRouter();
  const registered = useRef(false);

  useEffect(() => {
    setRouter(router);
  }, [router]);

  useEffect(() => {
    setOnBookingChanged(() => {
      utils.viewer.bookings.invalidate();
    });
  }, [utils]);

  useEffect(() => {
    if (registered.current) return;
    registered.current = true;
    registerCalcomTools(registerTool, utils.client, utils);
  }, [registerTool, utils.client]);

  return (
    <>
    <TamboPageContext />
    <MessageThreadPanel
      className="right"
      initialSuggestions={[
        {
          id: "1",
          title: "My bookings",
          detailedSuggestion: "Show me my upcoming bookings",
          messageId: "",
        },
        {
          id: "2",
          title: "Create event type",
          detailedSuggestion: "Create a new 30 minute meeting event type",
          messageId: "",
        },
        {
          id: "3",
          title: "Check availability",
          detailedSuggestion: "What's my availability for this week?",
          messageId: "",
        },
      ]}
    />
    </>
  );
}
