"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { disconnectCalendar, setAutoApprove, syncCalendarNow } from "@/app/actions";
import { FormMessage, SubmitButton } from "./SubmitButton";

export type CalendarConn = {
  account_label: string | null; status: string; last_synced_at: string | null; last_error: string | null;
  import_id: string | null; auto_approve: boolean; review: number; days: number;
} | null;

export function ConnectionsPanel({ conn, configured, notice }: { conn: CalendarConn; configured: boolean; notice?: string }) {
  const [state, sync] = useActionState(syncCalendarNow, undefined);
  const [confirm, setConfirm] = useState(false);

  return (
    <section className="mb-10">
      <h2 className="h-display text-xl">Connected sources</h2>
      <p className="mt-1 mb-4 text-sm text-muted">Optional, read-only, and off until you turn them on. Clone checks for new data every few hours. Disconnect any time.</p>
      {notice && <p className="mb-3 text-sm text-warn">{notice}</p>}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
            </span>
            <div>
              <p className="font-medium">Google Calendar</p>
              <p className="text-sm text-muted">
                {conn ? (
                  conn.status === "needs_reconnect" ? <span className="text-warn">Access expired: reconnect to keep syncing.</span> :
                  <>Connected{conn.account_label ? ` as ${conn.account_label}` : ""} · {conn.days} days read{conn.last_synced_at ? ` · last sync ${new Date(conn.last_synced_at).toLocaleString()}` : " · first sync running"}</>
                ) : "Notable events, routines and the people you spend time with. Reads event titles, times and places; never attendee emails."}
              </p>
            </div>
          </div>
          {!conn || conn.status === "needs_reconnect" ? (
            configured ? <a href="/api/connectors/google-calendar/start" className="btn-primary">{conn ? "Reconnect" : "Connect"}</a>
              : <span className="chip">Coming soon</span>
          ) : (
            <form action={sync}><SubmitButton className="btn-outline" pendingText="Syncing…">Sync now</SubmitButton></form>
          )}
        </div>

        {conn && conn.import_id && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
            <form action={setAutoApprove} className="flex items-center gap-2">
              <input type="hidden" name="import_id" value={conn.import_id} />
              <input type="hidden" name="auto_approve" value={conn.auto_approve ? "" : "on"} />
              <span className="text-muted">New memories: <b className="text-ink">{conn.auto_approve ? "added automatically" : "wait for your review"}</b></span>
              <button className="btn-ghost px-2 py-1 text-xs">{conn.auto_approve ? "Require review" : "Add automatically"}</button>
            </form>
            <div className="flex items-center gap-1">
              {conn.review > 0 && <Link href={`/imports/${conn.import_id}`} className="btn-outline px-3 py-1 text-xs">Review {conn.review}</Link>}
              {confirm ? (
                <form action={disconnectCalendar} className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" name="delete_data" /> also delete its memories</label>
                  <button className="btn px-3 py-1 text-xs text-warn">Disconnect</button>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setConfirm(false)}>Cancel</button>
                </form>
              ) : <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setConfirm(true)}>Disconnect</button>}
            </div>
          </div>
        )}
        {conn?.last_error && conn.status !== "needs_reconnect" && <p className="mt-3 text-xs text-warn">Last sync problem: {conn.last_error}</p>}
        <div className="mt-2"><FormMessage state={state} /></div>
      </div>
      <p className="mt-2 text-xs text-muted">More sources (photos, music, fitness) are planned, each with its own permission.</p>
    </section>
  );
}
