"use client";

import { useMemo, useState } from "react";
import { Printer } from "lucide-react";

// Everything here runs in the browser: nothing typed is sent anywhere or stored.

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  return n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`;
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ones[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** Indian numbering: 125000 → "One Lakh Twenty Five Thousand". */
export function rupeesInWords(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "Zero";
  let n = Math.floor(amount);
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

const MAX_MONTHS = 24;
const paymentModes = ["Cash", "UPI", "Bank transfer", "Cheque"] as const;
const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

/** "YYYY-MM" months from `from` to `to`, inclusive, at most MAX_MONTHS. */
function monthsBetween(from: string, to: string): Date[] {
  if (!/^\d{4}-\d{2}$/.test(from) || !/^\d{4}-\d{2}$/.test(to)) return [];
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  const out: Date[] = [];
  for (let y = fy, m = fm; (y < ty || (y === ty && m <= tm)) && out.length < MAX_MONTHS; m === 12 ? (y++, m = 1) : m++) out.push(new Date(y, m - 1, 1));
  return out;
}

const field = "mt-1.5 w-full rounded-xl border border-stone-200 bg-cream-50 px-4 py-3 text-sm outline-none focus:border-brand-500";
const labelClass = "block text-sm font-medium text-stone-800";

export function RentReceiptForm() {
  const [form, setForm] = useState({ tenant: "", landlord: "", pan: "", address: "", rent: "", from: "", to: "", mode: "UPI" as (typeof paymentModes)[number] });
  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const rent = Math.round(Number(form.rent) || 0);
  const months = useMemo(() => monthsBetween(form.from, form.to), [form.from, form.to]);
  const ready = form.tenant.trim() && form.landlord.trim() && form.address.trim() && rent > 0 && months.length > 0;
  const panNeeded = rent * 12 > 100000 && !form.pan.trim();
  const panInvalid = form.pan.trim() !== "" && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.pan.trim().toUpperCase());
  const needsStamp = form.mode === "Cash" && rent > 5000;

  return (
    <div>
      {/* Printing shows only the receipts (Save as PDF from the print dialog). */}
      <style>{`@media print { body * { visibility: hidden !important; } #rent-receipts, #rent-receipts * { visibility: visible !important; } #rent-receipts { position: absolute; left: 0; top: 0; width: 100%; } .receipt { break-inside: avoid; page-break-inside: avoid; } }`}</style>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
        <label className={labelClass}>Tenant name<input className={field} value={form.tenant} onChange={update("tenant")} autoComplete="name" /></label>
        <label className={labelClass}>Landlord name<input className={field} value={form.landlord} onChange={update("landlord")} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Rented property address<textarea className={field} rows={2} value={form.address} onChange={update("address")} /></label>
        <label className={labelClass}>Monthly rent (₹)<input className={field} type="number" min="1" inputMode="numeric" value={form.rent} onChange={update("rent")} /></label>
        <label className={labelClass}>Paid by
          <select className={field} value={form.mode} onChange={update("mode")}>{paymentModes.map((mode) => <option key={mode}>{mode}</option>)}</select>
        </label>
        <label className={labelClass}>From month<input className={field} type="month" value={form.from} onChange={update("from")} /></label>
        <label className={labelClass}>To month<input className={field} type="month" value={form.to} onChange={update("to")} /></label>
        <label className={`${labelClass} sm:col-span-2`}>Landlord PAN <span className="font-normal text-stone-500">(optional)</span>
          <input className={`${field} uppercase`} value={form.pan} onChange={update("pan")} maxLength={10} placeholder="ABCDE1234F" />
          <span className="mt-1.5 block text-xs font-normal text-stone-500">Your employer needs the landlord&apos;s PAN when the rent is more than ₹1 lakh a year (over ₹8,333 a month).</span>
          {panNeeded && <span className="mt-1 block text-xs font-medium text-amber-800">At {inr(rent)} a month the rent is over ₹1 lakh a year, so add the landlord&apos;s PAN (or a declaration from them if they have none).</span>}
          {panInvalid && <span className="mt-1 block text-xs font-medium text-red-700">A PAN looks like ABCDE1234F: five letters, four digits, one letter.</span>}
        </label>
      </form>

      {needsStamp && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Rent paid in cash above ₹5,000: stick a ₹1 revenue stamp on each printed receipt and have the landlord sign across it.</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!ready} onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-50">
          <Printer className="h-4 w-4" /> Print or save as PDF
        </button>
        <p className="text-sm text-stone-500">{ready ? `${months.length} receipt${months.length === 1 ? "" : "s"}, one per month.` : "Fill in the names, address, rent and months to see your receipts."}{months.length === MAX_MONTHS ? ` At most ${MAX_MONTHS} months at a time.` : ""}</p>
      </div>

      {ready && (
        <div id="rent-receipts" className="mt-6 space-y-4">
          {months.map((month, index) => {
            const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
            const name = month.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
            const period = `${month.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} to ${last.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
            return (
              <section key={name} className="receipt rounded-2xl border border-stone-300 bg-white p-6 text-sm text-stone-800">
                <div className="flex items-baseline justify-between gap-4 border-b border-stone-200 pb-3">
                  <h3 className="text-lg font-bold text-stone-950">Rent Receipt – {name}</h3>
                  <span className="text-xs text-stone-500">No. {String(index + 1).padStart(2, "0")}</span>
                </div>
                <p className="mt-4 leading-7">
                  Received a sum of <b>{inr(rent)}</b> (Rupees {rupeesInWords(rent)} only) from <b>{form.tenant.trim()}</b> towards the rent of <b>{form.address.trim()}</b> for the period {period}, paid by {form.mode.toLowerCase()}.
                </p>
                <div className="mt-6 flex items-end justify-between gap-6">
                  <div className="leading-6">
                    <p>Landlord: <b>{form.landlord.trim()}</b></p>
                    {form.pan.trim() && <p>PAN: <b>{form.pan.trim().toUpperCase()}</b></p>}
                    <p>Date: {last.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                  </div>
                  <div className="flex items-end gap-4">
                    {needsStamp && <div className="grid h-16 w-14 place-items-center border border-dashed border-stone-400 text-center text-[10px] leading-3 text-stone-500">Revenue stamp ₹1</div>}
                    <div className="w-40 border-t border-stone-400 pt-1 text-center text-xs text-stone-500">Landlord&apos;s signature</div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
