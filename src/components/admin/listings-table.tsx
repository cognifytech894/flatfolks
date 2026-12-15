"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Check, Eye, LogOut, Pencil, Trash2, X } from "lucide-react";
import { sessionEnded } from "@/components/admin/session-ended";

type AdminListing = { id: string; title: string; location: string; rent: number; status?: string; listingKind?: string; ownerName?: string; managedByAdmin?: boolean };

export function ListingsTable({ initialListings }: { initialListings: AdminListing[] }) {
  const [listings, setListings] = useState(initialListings);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  // The row being edited, with its draft title and location.
  const [editing, setEditing] = useState<{ id: string; title: string; location: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  async function save() {
    if (!editing) return;
    const original = listings.find((listing) => listing.id === editing.id);
    const title = editing.title.trim();
    const location = editing.location.trim();
    if (!title || !location) { setMessage("Title and location can't be empty."); return; }
    const changes = { ...(title !== original?.title ? { title } : {}), ...(location !== original?.location ? { location } : {}) };
    if (!Object.keys(changes).length) { setEditing(null); return; }
    setMessage(""); setNotice(""); setSaving(true);
    const response = await fetch("/api/admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editing.id, ...changes }) });
    setSaving(false);
    if (sessionEnded(response)) return;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "Could not update this listing."); return; }
    setListings((current) => current.map((listing) => listing.id === editing.id ? { ...listing, title: data.title, location: data.location } : listing));
    setEditing(null);
    setNotice(`Saved. The post now lives at ${data.path}${data.path?.startsWith("/property/") ? " (no city recognised in the location, so it stays out of Google until it names one, like \"Sector 62, Noida\")" : ""}.`);
  }

  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
    setMessage("");
    const response = await fetch(`/api/listings?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (sessionEnded(response)) return;
    if (!response.ok && response.status !== 204) { setMessage("Could not delete this listing."); return; }
    setListings((current) => current.filter((listing) => listing.id !== id));
  }

  async function setManaged(id: string, managedByAdmin: boolean) {
    setMessage("");
    const response = await fetch("/api/admin/listings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, managedByAdmin }) });
    if (sessionEnded(response)) return;
    if (!response.ok) { setMessage("Could not update this listing."); return; }
    setListings((current) => current.map((listing) => listing.id === id ? { ...listing, managedByAdmin } : listing));
  }

  async function logout() {
    await fetch("/api/admin/login", { method: "DELETE" });
    router.push("/admin/login");
  }

  return (
    <div className="mt-6 rounded-2xl border border-stone-200 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-stone-900">All listings ({listings.length})</h2>
        <button type="button" onClick={logout} className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-cream-50">
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
      {message && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{message}</p>}
      {notice && <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">{notice}</p>}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
              <th className="pb-2 pr-3">Title</th>
              <th className="pb-2 pr-3">Type</th>
              <th className="pb-2 pr-3">Location</th>
              <th className="pb-2 pr-3">Rent</th>
              <th className="pb-2 pr-3">Owner</th>
              <th className="pb-2 pr-3">Status</th>
              <th className="pb-2 pr-3" title="Admin-managed posts are never removed for owner inactivity">Admin-managed</th>
              <th className="pb-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {listings.map((listing) => {
              const isEditing = editing?.id === listing.id;
              const input = "w-full min-w-40 rounded-lg border border-stone-300 px-2 py-1.5 text-sm focus:border-brand-500 focus:outline-none";
              return (
              <tr key={listing.id} className="border-b border-stone-100 last:border-0">
                <td className="py-2.5 pr-3 font-medium text-stone-800">
                  {isEditing
                    ? <input value={editing.title} maxLength={200} onChange={(event) => setEditing({ ...editing, title: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") save(); if (event.key === "Escape") setEditing(null); }} aria-label="Listing title" className={input} autoFocus />
                    : listing.title}
                </td>
                <td className="py-2.5 pr-3 text-stone-600">{listing.listingKind === "flat-requirement" ? "Requirement" : "Offer"}</td>
                <td className="py-2.5 pr-3 text-stone-600">
                  {isEditing
                    ? <input value={editing.location} maxLength={200} onChange={(event) => setEditing({ ...editing, location: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") save(); if (event.key === "Escape") setEditing(null); }} aria-label="Listing location" placeholder="Sector 62, Noida" className={input} />
                    : listing.location}
                </td>
                <td className="py-2.5 pr-3 text-stone-600">₹{listing.rent.toLocaleString("en-IN")}</td>
                <td className="py-2.5 pr-3 text-stone-600">{listing.ownerName || "—"}</td>
                <td className="py-2.5 pr-3 text-stone-600">{listing.status || "published"}</td>
                <td className="py-2.5 pr-3">
                  <input type="checkbox" checked={Boolean(listing.managedByAdmin)} onChange={(event) => setManaged(listing.id, event.target.checked)} aria-label={`Admin-managed: ${listing.title}`} className="h-4 w-4" />
                </td>
                <td className="py-2.5">
                  <div className="flex items-center gap-3">
                    {isEditing ? (
                      <>
                        <button type="button" onClick={save} disabled={saving} aria-label="Save changes" title="Save" className="text-brand-700 hover:text-brand-900 disabled:opacity-50"><Check className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setEditing(null)} aria-label="Cancel editing" title="Cancel" className="text-stone-500 hover:text-stone-800"><X className="h-4 w-4" /></button>
                      </>
                    ) : (
                      <button type="button" onClick={() => { setMessage(""); setNotice(""); setEditing({ id: listing.id, title: listing.title, location: listing.location }); }} aria-label={`Edit title and location of ${listing.title}`} title="Edit title and location" className="text-stone-500 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>
                    )}
                    <Link href={`/property/${listing.id}`} target="_blank" aria-label="View listing" className="text-stone-500 hover:text-brand-600"><Eye className="h-4 w-4" /></Link>
                    <button type="button" onClick={() => remove(listing.id, listing.title)} aria-label="Delete listing" className="text-stone-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
              );
            })}
            {listings.length === 0 && (
              <tr><td colSpan={8} className="py-6 text-center text-stone-500">No listings yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
