import { z } from "zod";
import type { UseTamboReturn } from "@tambo-ai/react";
import type { trpc } from "app/_trpc/trpc";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

type TrpcUtils = ReturnType<typeof trpc.useUtils>;
type TrpcClient = TrpcUtils["client"];
type RegisterToolFn = UseTamboReturn["registerTool"];

// Generic output schema since tRPC responses are dynamic
const jsonOutput = z.record(z.unknown()).describe("API response data");

// Strip null/undefined values from tool input so tRPC doesn't reject them
function cleanInput<T extends Record<string, unknown>>(input: T): T {
  return Object.fromEntries(
    Object.entries(input).filter(([, v]) => v != null),
  ) as T;
}

// Next.js router ref - set from the React component
let routerRef: AppRouterInstance | null = null;
export function setRouter(router: AppRouterInstance) {
  routerRef = router;
}

/**
 * Register all Cal.com tools with Tambo.
 * Called from a React component that has access to hooks.
 */
export function registerCalcomTools(
  registerTool: RegisterToolFn,
  client: TrpcClient,
  utils: TrpcUtils,
) {
  // ---- Bookings ----

  registerTool({
    name: "getBookings",
    description: "Get the user's bookings. Filter by status (upcoming/past/cancelled/unconfirmed). Returns booking id, uid, title, startTime, endTime, attendees, and status. The uid is needed for cancellation.",
    inputSchema: z.object({
      status: z
        .enum(["upcoming", "recurring", "past", "cancelled", "unconfirmed"])
        .optional()
        .describe("Filter by status. Defaults to upcoming."),
      limit: z.number().optional().describe("Max bookings to return (default 10)"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { status?: string; limit?: number }) => {
      const filters: Record<string, unknown> = {};
      if (input.status) filters.status = input.status;
      return client.viewer.bookings.get.query({
        filters,
        limit: input.limit ?? 10,
        offset: 0,
      } as any);
    },
  });

  registerTool({
    name: "getBookingDetails",
    description: "Get full details of a specific booking by its UID.",
    inputSchema: z.object({
      bookingUid: z.string().describe("The booking UID"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { bookingUid: string }) =>
      client.viewer.bookings.find.query({ bookingUid: input.bookingUid } as any),
  });

  // ---- Event Types ----

  registerTool({
    name: "listEventTypes",
    description: "List all event types for the user with names, durations, and slugs.",
    inputSchema: z.object({}),
    outputSchema: jsonOutput,
    tool: async () => client.viewer.eventTypes.list.query(),
  });

  // ---- Availability ----

  registerTool({
    name: "getAvailability",
    description: "Get the user's availability schedules with working hours and timezones.",
    inputSchema: z.object({}),
    outputSchema: jsonOutput,
    tool: async () => client.viewer.availability.list.query(),
  });

  registerTool({
    name: "getScheduleDetails",
    description: "Get details of a specific availability schedule by ID.",
    inputSchema: z.object({
      scheduleId: z.number().describe("Schedule ID"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { scheduleId: number }) =>
      client.viewer.availability.schedule.get.query(cleanInput(input) as any),
  });

  // ---- User ----

  registerTool({
    name: "getUserInfo",
    description: "Get the current user's profile: name, email, username, timezone.",
    inputSchema: z.object({}),
    outputSchema: jsonOutput,
    tool: async () => client.viewer.me.get.query(),
  });

  registerTool({
    name: "getUserStats",
    description: "Get user statistics and metrics.",
    inputSchema: z.object({}),
    outputSchema: jsonOutput,
    tool: async () => client.viewer.me.myStats.query(),
  });

  registerTool({
    name: "getUnconfirmedCount",
    description: "Get the count of bookings awaiting confirmation.",
    inputSchema: z.object({}),
    outputSchema: jsonOutput,
    tool: async () => client.viewer.me.bookingUnconfirmedCount.query(),
  });

  // ---- Write: Bookings ----

  registerTool({
    name: "cancelBooking",
    description: "Cancel a booking by its UID (string, not numeric ID). Get the UID from getBookings first. Optionally provide a cancellation reason.",
    inputSchema: z.object({
      uid: z.string().describe("The booking UID (string) to cancel. Get this from getBookings results."),
      cancellationReason: z.string().optional().describe("Cancellation reason shown to attendees"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { uid: string; cancellationReason?: string }) => {
      // Cal.com uses a dedicated CSRF endpoint for cancellations
      const csrfRes = await fetch("/api/csrf?sameSite=none", { cache: "no-store" });
      const { csrfToken } = await csrfRes.json();
      const result = await fetch("/api/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: input.uid,
          cancellationReason: input.cancellationReason,
          csrfToken,
        }),
      }).then((r) => r.json());
      await utils.viewer.bookings.invalidate();
      return result;
    },
  });

  registerTool({
    name: "confirmBooking",
    description: "Confirm a pending/unconfirmed booking.",
    inputSchema: z.object({
      bookingId: z.number().describe("The booking ID to confirm"),
      reason: z.string().optional().describe("Reason for confirming"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { bookingId: number; reason?: string }) => {
      const result = await client.viewer.bookings.confirm.mutate(cleanInput(input) as any);
      await utils.viewer.bookings.invalidate();
      return result;
    },
  });

  registerTool({
    name: "requestReschedule",
    description: "Request to reschedule a booking. Sends a reschedule link to the attendee.",
    inputSchema: z.object({
      bookingId: z.number().describe("The booking ID to reschedule"),
      reason: z.string().optional().describe("Reason for rescheduling"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { bookingId: number; reason?: string }) => {
      const result = await client.viewer.bookings.requestReschedule.mutate({
        bookingId: input.bookingId,
        rescheduleReason: input.reason,
      } as any);
      await utils.viewer.bookings.invalidate();
      return result;
    },
  });

  registerTool({
    name: "editBookingLocation",
    description: "Change the location/link for an existing booking.",
    inputSchema: z.object({
      bookingId: z.number().describe("The booking ID"),
      newLocation: z.string().describe("New location or meeting link"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { bookingId: number; newLocation: string }) => {
      const result = await client.viewer.bookings.editLocation.mutate(cleanInput(input) as any);
      await utils.viewer.bookings.invalidate();
      return result;
    },
  });

  registerTool({
    name: "addGuestsToBooking",
    description: "Add additional guest emails to an existing booking.",
    inputSchema: z.object({
      bookingId: z.number().describe("The booking ID"),
      guests: z.array(z.string()).describe("Guest email addresses to add"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { bookingId: number; guests: string[] }) => {
      const result = await client.viewer.bookings.addGuests.mutate(cleanInput(input) as any);
      await utils.viewer.bookings.invalidate();
      return result;
    },
  });

  // ---- Write: Event Types ----

  registerTool({
    name: "deleteEventType",
    description: "Delete an event type by ID. This is permanent.",
    inputSchema: z.object({
      id: z.number().describe("Event type ID to delete"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { id: number }) => {
      const result = await client.viewer.eventTypes.delete.mutate(cleanInput(input) as any);
      await utils.viewer.eventTypes.invalidate();
      return result;
    },
  });

  // ---- Write: Schedules ----

  registerTool({
    name: "createSchedule",
    description: "Create a new availability schedule.",
    inputSchema: z.object({
      name: z.string().describe("Name for the schedule"),
      timezone: z.string().optional().describe("Timezone (e.g. 'America/New_York')"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { name: string; timezone?: string }) => {
      const result = await client.viewer.availability.schedule.create.mutate(cleanInput(input) as any);
      await utils.viewer.availability.invalidate();
      return result;
    },
  });

  registerTool({
    name: "deleteSchedule",
    description: "Delete an availability schedule by ID.",
    inputSchema: z.object({
      scheduleId: z.number().describe("Schedule ID to delete"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { scheduleId: number }) => {
      const result = await client.viewer.availability.schedule.delete.mutate(cleanInput(input) as any);
      await utils.viewer.availability.invalidate();
      return result;
    },
  });

  // ---- Write: Profile ----

  registerTool({
    name: "updateProfile",
    description: "Update the user's profile: name, username, bio, timezone, theme.",
    inputSchema: z.object({
      name: z.string().optional().describe("Display name"),
      username: z.string().optional().describe("Username (URL slug)"),
      bio: z.string().optional().describe("Bio/description"),
      timeZone: z.string().optional().describe("Timezone"),
      weekStart: z.string().optional().describe("Week start day"),
      theme: z.enum(["light", "dark"]).optional().describe("Booking page theme"),
      appTheme: z.enum(["light", "dark"]).optional().describe("Dashboard/app theme - this is what changes the UI the user sees"),
      brandColor: z.string().optional().describe("Brand color hex for light mode booking pages (e.g. '#B6FFDD')"),
      darkBrandColor: z.string().optional().describe("Brand color hex for dark mode booking pages"),
      hideBranding: z.boolean().optional().describe("Hide Cal.com branding"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: Record<string, unknown>) => {
      const cleaned = Object.fromEntries(
        Object.entries(input).filter(([, v]) => v != null),
      );
      const result = await client.viewer.me.updateProfile.mutate(cleaned as any);
      await utils.viewer.me.invalidate();
      // Apply theme client-side so UI updates immediately
      const themeValue = (cleaned.appTheme ?? cleaned.theme) as string | undefined;
      if (themeValue && typeof document !== "undefined") {
        document.documentElement.classList.remove("light", "dark");
        document.documentElement.classList.add(themeValue);
        document.documentElement.setAttribute("data-theme", themeValue);
      }
      return result;
    },
  });

  // ---- Navigation ----

  registerTool({
    name: "navigateTo",
    description: `Navigate the user to a Cal.com page. ALWAYS use this when the user mentions going to a page, reviewing something, or when it makes sense to show them the actual Cal.com UI alongside chat responses. Prefer navigating AND showing inline components together so the user sees both the full page and a summary in chat.

Available pages:
- /event-types - Manage event types
- /bookings/upcoming - Upcoming bookings
- /bookings/past - Past bookings
- /bookings/cancelled - Cancelled bookings
- /bookings/unconfirmed - Unconfirmed bookings
- /availability - Availability schedules
- /apps - App store / integrations
- /workflows - Automation workflows
- /settings/my-account/profile - Profile settings
- /settings/my-account/general - General settings
- /settings/my-account/calendars - Connected calendars
- /settings/my-account/appearance - Theme and branding
- /teams - Team management`,
    inputSchema: z.object({
      path: z.string().describe("The page path to navigate to (e.g. /bookings/upcoming)"),
    }),
    outputSchema: jsonOutput,
    tool: async (input: { path: string }) => {
      if (routerRef) {
        routerRef.push(input.path);
        // Wait a tick then refresh server components without losing client state
        await new Promise((r) => setTimeout(r, 100));
        routerRef.refresh();
      }
      return { navigated: input.path };
    },
  });
}
