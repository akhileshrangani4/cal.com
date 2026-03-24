"use client";

import { withTamboInteractable } from "@tambo-ai/react";
import { usePathname, useRouter } from "next/navigation";
import { z } from "zod";

// ---- Page Navigation Interactable ----
// This sits in the layout and tells the AI what page the user is on

function CurrentPageIndicator({ currentPath }: { currentPath: string }) {
  return null; // Invisible - just provides context to the AI
}

export const InteractableCurrentPage = withTamboInteractable(
  CurrentPageIndicator,
  {
    componentName: "CurrentPage",
    description:
      "Shows the current Cal.com page the user is viewing. The AI can change the path to navigate the user to a different page.",
    propsSchema: z.object({
      currentPath: z
        .string()
        .describe(
          "Current page path (e.g. /bookings/upcoming, /event-types, /availability, /settings/my-account/profile)",
        ),
    }),
  },
);

// ---- Current Page Context Provider ----
// Renders the interactable and keeps it updated with the current path

export function TamboPageContext() {
  const pathname = usePathname();

  return (
    <InteractableCurrentPage
      currentPath={pathname}
      onPropsUpdate={(newProps) => {
        if (newProps.currentPath && newProps.currentPath !== pathname) {
          // Use window.location for reliable navigation in Next.js App Router
          window.location.href = newProps.currentPath;
        }
      }}
    />
  );
}
