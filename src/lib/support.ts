// Support tickets: categories, priorities, statuses and human-readable labels
// Shared between server actions and client components.

export const TICKET_CATEGORIES = ["booking", "payment", "payout", "account", "design", "technical", "other"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ["open", "in_progress", "awaiting_reply", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_reply: "Waiting for your reply",
  resolved: "Resolved",
  closed: "Closed",
};

export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  booking: "Booking",
  payment: "Customer payment",
  payout: "Payout",
  account: "Account & verification",
  design: "Designs",
  technical: "App problem",
  other: "Something else",
};
