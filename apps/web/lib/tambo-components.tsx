"use client";

import { useState } from "react";
import type { TamboComponent } from "@tambo-ai/react";
import { z } from "zod";

// Global callback for cache invalidation after component actions
let onBookingChanged: (() => void) | null = null;
export function setOnBookingChanged(cb: () => void) {
  onBookingChanged = cb;
}

// ---- Booking Card with Actions ----

const BookingCardSchema = z.object({
  id: z.number().describe("Booking ID"),
  uid: z.string().describe("Booking UID for actions"),
  title: z.string().describe("Event title"),
  startTime: z.string().describe("Start time as ISO string"),
  endTime: z.string().describe("End time as ISO string"),
  attendeeName: z.string().optional().describe("Name of the attendee"),
  attendeeEmail: z.string().optional().describe("Email of the attendee"),
  status: z.string().optional().describe("Booking status"),
  location: z.string().optional().describe("Meeting location or link"),
});

function BookingCard({
  id,
  uid,
  title,
  startTime,
  endTime,
  attendeeName,
  attendeeEmail,
  status,
  location,
}: z.infer<typeof BookingCardSchema>) {
  const [cardStatus, setCardStatus] = useState(status ?? "upcoming");
  const [loading, setLoading] = useState(false);

  const start = startTime ? new Date(startTime) : null;
  const end = endTime ? new Date(endTime) : null;

  const handleCancel = async () => {
    setLoading(true);
    try {
      const csrfRes = await fetch("/api/csrf?sameSite=none", { cache: "no-store" });
      const { csrfToken } = await csrfRes.json();
      await fetch("/api/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, cancellationReason: "Cancelled from chat", csrfToken }),
      });
      setCardStatus("cancelled");
      onBookingChanged?.();
    } finally {
      setLoading(false);
    }
  };

  const handleReschedule = async () => {
    window.open(`/reschedule/${uid}`, "_blank");
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">{title}</h3>
        <span
          className={`text-xs px-2 py-0.5 rounded-full ${
            cardStatus === "cancelled"
              ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {cardStatus}
        </span>
      </div>
      {start && end && (
        <p className="text-xs text-muted-foreground">
          {start.toLocaleDateString()} {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          {" - "}
          {end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
      {attendeeName && (
        <p className="text-xs">
          <span className="text-muted-foreground">With:</span> {attendeeName}
          {attendeeEmail && ` (${attendeeEmail})`}
        </p>
      )}
      {location && (
        <p className="text-xs text-muted-foreground truncate">{location}</p>
      )}
      {cardStatus !== "cancelled" && (
        <div className="flex gap-2 pt-1">
          <button
            onClick={handleCancel}
            disabled={loading}
            className="text-xs px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
          >
            {loading ? "Cancelling..." : "Cancel"}
          </button>
          <button
            onClick={handleReschedule}
            className="text-xs px-3 py-1.5 rounded-md border border-border text-foreground hover:bg-muted transition-colors"
          >
            Reschedule
          </button>
        </div>
      )}
    </div>
  );
}

// ---- Booking List ----

const BookingListSchema = z.object({
  bookings: z
    .array(
      z.object({
        id: z.number().describe("Booking ID"),
        uid: z.string().describe("Booking UID"),
        title: z.string().describe("Event title"),
        startTime: z.string().describe("Start time as ISO string"),
        endTime: z.string().describe("End time as ISO string"),
        attendeeName: z.string().optional().describe("Attendee name"),
        status: z.string().optional().describe("Booking status"),
      }),
    )
    .describe("List of bookings"),
  heading: z.string().optional().describe("Optional heading for the list"),
});

function BookingList({
  bookings,
  heading,
}: z.infer<typeof BookingListSchema>) {
  return (
    <div className="space-y-2">
      {heading && (
        <h3 className="font-semibold text-sm mb-2">{heading}</h3>
      )}
      {bookings?.map((booking) => {
        const start = new Date(booking.startTime);
        return (
          <div
            key={booking.id}
            className="flex items-center justify-between rounded-md border border-border p-3 text-xs"
          >
            <div>
              <p className="font-medium">{booking.title}</p>
              <p className="text-muted-foreground">
                {start.toLocaleDateString()} at{" "}
                {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <div className="text-right">
              {booking.attendeeName && (
                <p className="text-muted-foreground">{booking.attendeeName}</p>
              )}
              {booking.status && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {booking.status}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {(!bookings || bookings.length === 0) && (
        <p className="text-xs text-muted-foreground">No bookings found.</p>
      )}
    </div>
  );
}

// ---- Event Type Card with Toggle ----

const EventTypeCardSchema = z.object({
  id: z.number().describe("Event type ID"),
  title: z.string().describe("Event type name"),
  slug: z.string().describe("URL slug"),
  length: z.number().describe("Duration in minutes"),
  description: z.string().optional().describe("Event description"),
  hidden: z.boolean().optional().describe("Whether the event type is hidden"),
  bookingUrl: z.string().optional().describe("Full booking URL"),
});

function EventTypeCard({
  id,
  title,
  slug,
  length,
  description,
  hidden,
}: z.infer<typeof EventTypeCardSchema>) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    const url = `${window.location.origin}/${slug}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">{title}</h3>
        <span className="text-xs text-muted-foreground">{length} min</span>
      </div>
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">/{slug}</p>
        {hidden && (
          <span className="text-xs text-orange-500">Hidden</span>
        )}
      </div>
      <div className="flex gap-2 pt-1">
        <button
          onClick={handleCopyLink}
          className="text-xs px-3 py-1.5 rounded-md border border-border text-foreground hover:bg-muted transition-colors"
        >
          {copied ? "Copied!" : "Copy Link"}
        </button>
        <button
          onClick={() => window.open(`/${slug}`, "_blank")}
          className="text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Preview
        </button>
      </div>
    </div>
  );
}

// ---- Availability Card ----

const AvailabilityCardSchema = z.object({
  name: z.string().describe("Schedule name"),
  timezone: z.string().describe("Timezone"),
  isDefault: z.boolean().optional().describe("Whether this is the default schedule"),
  availability: z
    .array(
      z.object({
        days: z.array(z.number()).describe("Days of week (0=Sun, 6=Sat)"),
        startTime: z.string().describe("Start time (HH:MM)"),
        endTime: z.string().describe("End time (HH:MM)"),
      }),
    )
    .optional()
    .describe("Availability windows"),
});

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function AvailabilityCard({
  name,
  timezone,
  isDefault,
  availability,
}: z.infer<typeof AvailabilityCardSchema>) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">{name}</h3>
        {isDefault && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
            Default
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{timezone}</p>
      {availability?.map((slot, i) => (
        <div key={i} className="text-xs">
          <span className="text-muted-foreground">
            {slot.days?.map((d) => dayNames[d]).join(", ") ?? ""}:
          </span>{" "}
          {slot.startTime ?? ""} - {slot.endTime ?? ""}
        </div>
      ))}
    </div>
  );
}

// ---- Quick Actions Panel ----

const QuickActionsSchema = z.object({
  actions: z
    .array(
      z.object({
        label: z.string().describe("Button label"),
        path: z.string().describe("Navigation path when clicked"),
        icon: z.string().optional().describe("Icon name: calendar, clock, user, settings, zap"),
      }),
    )
    .describe("List of quick action buttons"),
  heading: z.string().optional().describe("Panel heading"),
});

const icons: Record<string, string> = {
  calendar: "📅",
  clock: "⏰",
  user: "👤",
  settings: "⚙️",
  zap: "⚡",
  link: "🔗",
};

function QuickActions({
  actions,
  heading,
}: z.infer<typeof QuickActionsSchema>) {
  return (
    <div className="space-y-2">
      {heading && <h3 className="font-semibold text-sm">{heading}</h3>}
      <div className="grid grid-cols-2 gap-2">
        {actions?.map((action, i) => (
          <button
            key={i}
            onClick={() => (window.location.href = action.path)}
            className="flex items-center gap-2 p-3 rounded-lg border border-border bg-card hover:bg-muted transition-colors text-left"
          >
            <span>{icons[action.icon ?? "zap"] ?? "⚡"}</span>
            <span className="text-xs font-medium">{action.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- Registry ----

export const components: TamboComponent[] = [
  {
    name: "BookingCard",
    component: BookingCard,
    description:
      "Displays a single booking with title, time, attendee, status, and interactive Cancel/Reschedule buttons. ALWAYS prefer this over BookingList when the user wants to manage, review, or act on bookings. Render one BookingCard per booking.",
    propsSchema: BookingCardSchema,
  },
  {
    name: "BookingList",
    component: BookingList,
    description:
      "Displays a compact read-only list of bookings. Only use for quick summaries or counts. For anything interactive, use BookingCard instead.",
    propsSchema: BookingListSchema,
  },
  {
    name: "EventTypeCard",
    component: EventTypeCard,
    description:
      "Displays an event type with name, duration, slug, and action buttons (Copy Link, Preview). Use when showing event type details.",
    propsSchema: EventTypeCardSchema,
  },
  {
    name: "AvailabilityCard",
    component: AvailabilityCard,
    description:
      "Displays an availability schedule with days, times, and timezone. Use when showing user availability.",
    propsSchema: AvailabilityCardSchema,
  },
  {
    name: "QuickActions",
    component: QuickActions,
    description:
      "Displays a grid of quick action buttons that navigate to different Cal.com pages. Use when offering the user multiple next steps or a dashboard overview.",
    propsSchema: QuickActionsSchema,
  },
];
