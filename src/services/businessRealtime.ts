import type { Response } from "express";
import { supabase } from "../config/supabase.js";

const businessTables = [
  "business_shops",
  "inventory_products",
  "inventory_stock_movements",
  "business_invoices",
  "landlord_properties",
  "landlord_tenants",
  "landlord_payments",
  "church_offerings",
  "funeral_campaigns",
] as const;

type RealtimePayload = {
  eventType?: string;
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
};

const streams = new Map<string, Set<Response>>();
let started = false;

export function attachBusinessStream(userId: string, response: Response): () => void {
  let userStreams = streams.get(userId);
  if (!userStreams) {
    userStreams = new Set<Response>();
    streams.set(userId, userStreams);
  }
  userStreams.add(response);

  return () => {
    const current = streams.get(userId);
    current?.delete(response);
    if (current?.size === 0) streams.delete(userId);
  };
}

function publish(table: string, payload: RealtimePayload): void {
  const row = payload.new && Object.keys(payload.new).length
    ? payload.new
    : payload.old;
  const userId = typeof row?.user_id === "string" ? row.user_id : null;
  if (!userId) return;

  const recipients = streams.get(userId);
  if (!recipients?.size) return;

  // Only send a change signal, never database row contents.
  const event = JSON.stringify({
    table,
    eventType: payload.eventType ?? "UPDATE",
    recordId: typeof row?.id === "string" ? row.id : null,
    occurredAt: new Date().toISOString(),
  });
  const frame = `event: business:update\ndata: ${event}\n\n`;

  for (const response of recipients) {
    if (!response.destroyed && !response.writableEnded) {
      response.write(frame);
    }
  }
}

export function startBusinessRealtime(): void {
  if (started) return;
  started = true;

  let channel = supabase.channel("vsbil-business-suite-live");
  for (const table of businessTables) {
    channel = channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      (payload) => publish(table, payload as RealtimePayload),
    );
  }

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      console.info("[business-realtime] Supabase subscription active");
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      console.error("[business-realtime] Supabase channel status:", status);
    }
  });
}
