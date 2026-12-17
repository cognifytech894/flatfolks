"use client";

import { Suspense, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { useSearchParams } from "next/navigation";
import { Camera, CheckCircle2, Loader2, MapPin, Phone, X } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { countPlaces, searchLocations } from "@/data/indian-cities";
import { resolvePlace } from "@/lib/seo/locations";
import { compressImageFile } from "@/lib/compress-image";
import { PreferencesField } from "@/components/listing/preferences-field";
import { furnishingOptions, nearbyMetroMaxLength, type Furnishing } from "@/data/furnishing";
import { flatConfigurationOptions, listingAmenities, roomTypeOptions, tenantPreferenceOptions, type FlatConfiguration, type RoomType, type TenantPreference } from "@/data/listing-attributes";
import { parseBudget } from "@/lib/budget";

type RequiredField = "location" | "budget" | "availableFrom" | "contactPhone";

// Same rule as the listings API, so the form never accepts a number the server rejects.
function isValidPhone(phone: string) {
  return /^[\d\s+-]{7,20}$/.test(phone) && phone.replace(/\D/g, "").length >= 10;
}

type Form = { title: string; description: string; location: string; society: string; budget: string; deposit: string; availableFrom: string; genderPreference: "Male" | "Female" | "Family" | "Any"; propertyType: "Room" | "Apartment" | "Flat" | "PG"; contactPhone: string; bedrooms: string; bathrooms: string; furnishing: "" | Furnishing; nearbyMetro: string; flatConfiguration: "" | FlatConfiguration; roomType: "" | RoomType; tenantPreference: "" | TenantPreference };

function PostListing() {
  const params = useSearchParams();
  const isFlatRequirement = params.get("intent") === "flat";
  // Nothing is prefilled except what the visitor typed into a room search and
  // carried here with its "Post requirement" link (?location=&budget=).
  const carried = isFlatRequirement ? { location: (params.get("location") || "").trim(), budget: String(parseBudget({ budget: params.get("budget") || undefined }) || "") } : { location: "", budget: "" };
  const [form, setForm] = useState<Form>({ title: "", description: "", location: carried.location, society: "", budget: carried.budget, deposit: "", availableFrom: "", genderPreference: "Any", propertyType: "Flat", contactPhone: "", bedrooms: "1", bathrooms: "1", furnishing: "", nearbyMetro: "", flatConfiguration: "", roomType: "", tenantPreference: "" });
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>([]);
  const [images, setImages] = useState<{ id: string; preview: string; url?: string; uploading: boolean }[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<RequiredField, string>>>({});
  const locationSuggestions = searchLocations(form.location);

  const update = (field: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => (field in current ? { ...current, [field]: undefined } : current));
  };

  // Inline, per-field messages instead of the browser's one-at-a-time bubbles (the forms use noValidate).
  function validate(): Partial<Record<RequiredField, string>> {
    const found: Partial<Record<RequiredField, string>> = {};
    if (!form.location.trim()) found.location = isFlatRequirement ? "Enter the area or society you want to live in." : "Enter the area or society of the flat.";
    else if (isFlatRequirement && countPlaces(form.location) > 1) found.location = "Enter one location per post, like \"Sector 62, Noida\". Post again for another area.";
    if (!(Number(form.budget) >= 1)) found.budget = isFlatRequirement ? "Enter your maximum monthly budget." : "Enter the monthly rent.";
    if (!form.availableFrom) found.availableFrom = isFlatRequirement ? "Pick the date you need the flat from." : "Pick the date the flat is available from.";
    if (!form.contactPhone.trim()) found.contactPhone = "Enter a contact number.";
    else if (!isValidPhone(form.contactPhone.trim())) found.contactPhone = "Enter a valid 10-digit phone number.";
    return found;
  }
  const fieldError = (field: RequiredField) => errors[field] ? <p id={`post-${field}-error`} className="mt-1.5 text-sm font-medium text-red-700">{errors[field]}</p> : null;
  const invalidProps = (field: RequiredField) => ({ id: `post-${field}`, "aria-invalid": Boolean(errors[field]) || undefined, "aria-describedby": errors[field] ? `post-${field}-error` : undefined });
  const errorBorder = (field: RequiredField) => (errors[field] ? " border-red-500" : "");
  const toggleAmenity = (amenity: string) => setSelectedAmenities((current) => current.includes(amenity) ? current.filter((item) => item !== amenity) : [...current, amenity]);
  const togglePreference = (id: string) => setSelectedPreferences((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  useEffect(() => {
    const storedUser = localStorage.getItem("flatfolks_user");
    if (!storedUser) return;
    const user = JSON.parse(storedUser) as { phone?: string };
    if (user.phone) setForm((current) => ({ ...current, contactPhone: user.phone! }));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    const firstInvalid = (["location", "budget", "availableFrom", "contactPhone"] as const).find((field) => found[field]);
    if (firstInvalid) { setErrors(found); setStatus("idle"); setMessage(""); document.getElementById(`post-${firstInvalid}`)?.focus(); return; }
    if (images.some((image) => image.uploading)) { setStatus("error"); setMessage("Please wait for your photos to finish uploading."); return; }
    setStatus("saving"); setMessage("");
    try {
      const storedUser = localStorage.getItem("flatfolks_user");
      if (!storedUser) throw new Error("Please log in before publishing a post.");
      const owner = JSON.parse(storedUser) as { id?: string };
      if (!owner.id) throw new Error("Please log in again before publishing a post.");
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title || (isFlatRequirement ? "Looking for a flat" : "Flat available for a flatmate"),
          description: form.description,
          location: form.society.trim() ? `${form.society.trim()}, ${form.location}` : form.location,
          rent: Number(form.budget),
          deposit: isFlatRequirement ? 0 : Number(form.deposit) || 0,
          propertyType: form.propertyType,
          bedrooms: isFlatRequirement ? undefined : Number(form.bedrooms),
          bathrooms: isFlatRequirement ? undefined : Number(form.bathrooms),
          tags: selectedAmenities,
          preferences: selectedPreferences,
          images: isFlatRequirement ? [] : images.map((image) => image.url).filter((url): url is string => Boolean(url)),
          listingKind: isFlatRequirement ? "flat-requirement" : "flat-offer",
          availableFrom: form.availableFrom,
          genderPreference: form.genderPreference,
          ownerId: owner.id,
          contactPhone: form.contactPhone,
          furnishing: form.furnishing || undefined,
          nearbyMetro: isFlatRequirement ? undefined : form.nearbyMetro.trim() || undefined,
          // A requirement keeps only the field its "Looking for" choice showed.
          flatConfiguration: isFlatRequirement && form.propertyType !== "Apartment" ? undefined : form.flatConfiguration || undefined,
          roomType: form.propertyType === "Apartment" ? undefined : form.roomType || undefined,
          tenantPreference: isFlatRequirement || form.genderPreference === "Family" ? undefined : form.tenantPreference || undefined,
          status: "published",
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not publish your post.");
      track("listing_submit", { listing_kind: isFlatRequirement ? "requirement" : "room", photo_count: isFlatRequirement ? 0 : images.filter((image) => image.url).length });
      setStatus("success");
      setMessage(isFlatRequirement ? "Requirement posted! Flat owners can now find it under Find Flatmates." : "Flat posted! People looking for a flat can now find it under Find Flats.");
      setForm((current) => ({ title: "", description: "", location: "", society: "", budget: "", deposit: "", availableFrom: "", genderPreference: "Any", propertyType: "Flat", contactPhone: current.contactPhone, bedrooms: "1", bathrooms: "1", furnishing: "", nearbyMetro: "", flatConfiguration: "", roomType: "", tenantPreference: "" })); setSelectedAmenities([]); setSelectedPreferences([]); setImages([]);
    } catch (error) { setStatus("error"); setMessage(error instanceof Error ? error.message : "Could not publish your post."); }
  }

  function selectImage(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []).slice(0, 3 - images.length);
    event.target.value = "";
    files.forEach((file) => {
      const id = crypto.randomUUID();
      compressImageFile(file).then(async (compressed) => {
        setImages((current) => [...current, { id, preview: compressed, uploading: true }].slice(0, 3));
        try {
          const response = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: compressed }) });
          const result = await response.json() as { url?: string; error?: string };
          if (!response.ok || !result.url) throw new Error(result.error || "Could not upload photo.");
          setImages((current) => current.map((image) => image.id === id ? { ...image, url: result.url, uploading: false } : image));
        } catch (error) {
          setImages((current) => current.filter((image) => image.id !== id));
          setMessage(error instanceof Error ? error.message : "Could not upload photo.");
          setStatus("error");
        }
      });
    });
  }

  function removeImage(event: React.MouseEvent, id: string) {
    event.preventDefault();
    event.stopPropagation();
    setImages((current) => current.filter((image) => image.id !== id));
  }

  const heading = isFlatRequirement ? "Looking for a Flat" : "Looking for a Tenant";
  const fieldClass = "mt-2 w-full rounded-xl border border-stone-200 bg-cream-50 px-4 py-3 outline-none focus:border-brand-500";
  const labelClass = "block text-sm font-medium text-stone-700";

  const titleField = (
    <label className={labelClass}>
      Post title <span className="font-normal text-stone-500">(optional)</span>
      <input value={form.title} onChange={(event) => update("title", event.target.value)} className={fieldClass} placeholder={isFlatRequirement ? "Need a 1BHK near metro" : "1 room available in a 2BHK"} />
    </label>
  );

  const dateField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Need flat from" : "Flat available from"}
      <input required type="date" {...invalidProps("availableFrom")} value={form.availableFrom} onChange={(event) => update("availableFrom", event.target.value)} className={fieldClass + errorBorder("availableFrom")} />
      {fieldError("availableFrom")}
    </label>
  );

  const genderField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Preferred gender" : "Preferred tenant gender"}
      <select value={form.genderPreference} onChange={(event) => update("genderPreference", event.target.value as Form["genderPreference"])} className={fieldClass}>
        <option>Any</option>
        <option>Male</option>
        <option>Female</option>
        <option>Family</option>
      </select>
    </label>
  );

  const roomCountsField = (
    <div className="grid grid-cols-2 gap-4">
      <label className={labelClass}>
        Bedrooms
        <select value={form.bedrooms} onChange={(event) => update("bedrooms", event.target.value)} className={fieldClass}>
          {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        Bathrooms
        <select value={form.bathrooms} onChange={(event) => update("bathrooms", event.target.value)} className={fieldClass}>
          {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}
        </select>
      </label>
    </div>
  );

  const contactField = (
    <label className={labelClass}>
      Contact number
      <div className={`mt-2 flex items-center gap-2 rounded-xl border border-stone-200 bg-cream-50 px-4 py-3 focus-within:border-brand-500${errorBorder("contactPhone")}`}>
        <Phone className="h-4 w-4 text-stone-500" />
        <input required type="tel" {...invalidProps("contactPhone")} value={form.contactPhone} onChange={(event) => update("contactPhone", event.target.value)} className="w-full bg-transparent outline-none" placeholder="98765 43210" />
      </div>
      {fieldError("contactPhone")}
    </label>
  );

  // A location with no city in it ("Sector 134") can't be filed under a city
  // page. Only a hint: posts outside the cities FlatFolks covers are fine.
  const typedLocation = [form.society.trim(), form.location.trim()].filter(Boolean).join(", ");
  const needsCityName = form.location.trim().length >= 3 && !showLocationSuggestions && !resolvePlace(typedLocation) && /\b(sec(tor)?|society|tower|avenue|phase|block)\b/i.test(typedLocation);

  const locationField = (
    <label className={labelClass}>
      Location
      <div className="relative mt-2">
        <div className={`flex items-center gap-2 rounded-xl border border-stone-200 bg-cream-50 px-4 py-3 focus-within:border-brand-500${errorBorder("location")}`}>
          <MapPin className="h-4 w-4 text-stone-500" />
          <input
            required
            {...invalidProps("location")}
            value={form.location}
            onFocus={() => setShowLocationSuggestions(true)}
            onBlur={() => window.setTimeout(() => setShowLocationSuggestions(false), 150)}
            onChange={(event) => { update("location", event.target.value); setShowLocationSuggestions(true); }}
            autoComplete="off"
            className="w-full bg-transparent outline-none"
            placeholder="Sector 62, Noida"
          />
        </div>
        {showLocationSuggestions && locationSuggestions.length > 0 && (
          <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
            {locationSuggestions.map(({ label, hint, value }) => (
              <button
                type="button"
                key={`${label}-${hint}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { update("location", value); setShowLocationSuggestions(false); }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm hover:bg-brand-50"
              >
                <span className="font-medium text-stone-800">{label}</span>
                <span className="text-xs text-stone-500">{hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {fieldError("location") || (needsCityName && <p className="mt-1.5 text-sm text-amber-800">Add the city too, like &ldquo;{form.location.trim()}, Noida&rdquo;, so your post shows on that city&apos;s pages.</p>)}
    </label>
  );

  const societyField = (
    <label className={labelClass}>
      Society name <span className="font-normal text-stone-500">(optional)</span>
      <input
        value={form.society}
        onChange={(event) => update("society", event.target.value)}
        className={fieldClass}
        placeholder="e.g. Jaypee Klassic, ATS Pristine"
      />
    </label>
  );

  const budgetField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Max budget (₹/month)" : "Monthly rent (₹/month)"}
      {!isFlatRequirement && <span className="mt-1 block text-xs font-normal text-stone-500">{form.propertyType === "Apartment" ? "Rent for the whole flat." : "Rent for the room or bed you're offering, not the whole flat."}</span>}
      <input required min="1" type="number" inputMode="numeric" {...invalidProps("budget")} value={form.budget} onChange={(event) => update("budget", event.target.value)} className={fieldClass + errorBorder("budget")} placeholder="₹" />
      {fieldError("budget")}
    </label>
  );

  const depositField = (
    <label className={labelClass}>
      Security deposit (₹)
      <input min="0" type="number" inputMode="numeric" value={form.deposit} onChange={(event) => update("deposit", event.target.value)} className={fieldClass} placeholder="₹" />
    </label>
  );

  const propertyTypeField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Looking for" : "Property type"}
      <select value={form.propertyType} onChange={(event) => update("propertyType", event.target.value)} className={fieldClass}>
        <option>Flat</option>
        <option>Room</option>
        <option value="Apartment">Full flat</option>
      </select>
    </label>
  );

  const furnishingField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Preferred furnishing" : "Furnishing"} <span className="font-normal text-stone-500">(optional)</span>
      <select value={form.furnishing} onChange={(event) => update("furnishing", event.target.value)} className={fieldClass}>
        <option value="">{isFlatRequirement ? "No preference" : "Not specified"}</option>
        {furnishingOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );

  const flatConfigurationField = (
    <label className={labelClass}>
      Flat size <span className="font-normal text-stone-500">(optional)</span>
      <select value={form.flatConfiguration} onChange={(event) => update("flatConfiguration", event.target.value)} className={fieldClass}>
        <option value="">{isFlatRequirement ? "Any" : "Not specified"}</option>
        {flatConfigurationOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );

  const roomTypeField = (
    <label className={labelClass}>
      {isFlatRequirement ? "Room type" : "Room on offer"} <span className="font-normal text-stone-500">(optional)</span>
      <select value={form.roomType} onChange={(event) => update("roomType", event.target.value)} className={fieldClass}>
        <option value="">{isFlatRequirement ? "Any" : "Not specified"}</option>
        {roomTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );

  const tenantPreferenceField = (
    <label className={labelClass}>
      Preferred tenants
      <select value={form.tenantPreference} onChange={(event) => update("tenantPreference", event.target.value)} className={fieldClass}>
        <option value="">Anyone</option>
        {tenantPreferenceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );

  const nearbyMetroField = (
    <label className={labelClass}>
      Nearest metro station <span className="font-normal text-stone-500">(optional)</span>
      <input value={form.nearbyMetro} onChange={(event) => update("nearbyMetro", event.target.value)} maxLength={nearbyMetroMaxLength} className={fieldClass} placeholder="Name of the nearest metro station" />
    </label>
  );

  const amenitiesField = (
    <fieldset>
      <legend className="text-sm font-medium text-stone-700">Amenities</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {listingAmenities.map((amenity) => (
          <label key={amenity.value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
            <input type="checkbox" checked={selectedAmenities.includes(amenity.value)} onChange={() => toggleAmenity(amenity.value)} />
            {amenity.label}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const descriptionField = (
    <label className={labelClass}>
      Description <span className="font-normal text-stone-500">(optional)</span>
      <textarea
        value={form.description}
        onChange={(event) => update("description", event.target.value)}
        maxLength={2000}
        rows={4}
        className={`${fieldClass} resize-none`}
        placeholder={isFlatRequirement ? "Tell owners about yourself, your lifestyle, and what you're looking for" : "Describe the flat, nearby landmarks, house rules, and what makes it a good fit"}
      />
    </label>
  );

  const statusMessage = message ? (
    <p className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${status === "success" ? "bg-brand-50 text-brand-600" : "bg-red-50 text-red-700"}`}>
      {status === "success" && <CheckCircle2 className="h-4 w-4" />}
      {message}
    </p>
  ) : null;

  const imagesUploading = images.some((image) => image.uploading);
  const submitButton = (
    <button disabled={status === "saving" || imagesUploading} className="w-full rounded-xl bg-brand-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-70">
      {status === "saving" ? "Posting..." : imagesUploading ? "Uploading photos..." : "Publish post"}
    </button>
  );

  return (
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <BackLink />
        <section className="mt-5 rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm sm:p-9">
          <p className="text-sm font-semibold uppercase tracking-[.22em] text-brand-600">Create a post</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950">{heading}</h1>

          {isFlatRequirement ? (
            <form onSubmit={submit} noValidate className="mt-7 space-y-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-4">
                  {titleField}
                  {dateField}
                  {genderField}
                  {contactField}
                </div>
                <div className="space-y-4">
                  {locationField}
                  {propertyTypeField}
                  {/* A full flat is wanted by size (2 BHK); a flat share or room by private vs shared room. */}
                  {form.propertyType === "Apartment" ? flatConfigurationField : roomTypeField}
                  {furnishingField}
                  {budgetField}
                </div>
              </div>
              {amenitiesField}
              <PreferencesField selected={selectedPreferences} onToggle={togglePreference} />
              {descriptionField}
              {statusMessage}
              {submitButton}
            </form>
          ) : (
            <form onSubmit={submit} noValidate className="mt-7 space-y-6">
              <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-cream-50 p-5 text-center hover:border-brand-400 hover:bg-brand-50">
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={selectImage} className="hidden" />
                {images.length ? (
                  <div className="grid w-full grid-cols-3 gap-2">
                    {images.map((image, index) => (
                      <div key={image.id} className="relative">
                        <img src={image.url || image.preview} alt={`Flat preview ${index + 1}`} className="aspect-video w-full rounded-xl object-cover" />
                        {image.uploading && <div className="absolute inset-0 grid place-items-center rounded-xl bg-stone-900/40"><Loader2 className="h-5 w-5 animate-spin text-white" /></div>}
                        <button type="button" onClick={(event) => removeImage(event, image.id)} aria-label="Remove photo" className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-stone-900 text-white shadow-sm hover:bg-red-600">
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <Camera className="h-10 w-10 text-stone-500" />
                    <b className="mt-3 text-stone-700">Upload flat images</b>
                    <span className="mt-1 text-sm text-stone-500">Up to 3 JPG, PNG or WebP photos.</span>
                  </>
                )}
                <span className="mt-4 text-sm font-semibold text-brand-600">{images.length ? `Add another photo (${images.length}/3)` : "Choose photos"}</span>
              </label>
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {titleField}
                {societyField}
                {locationField}
                {propertyTypeField}
                {flatConfigurationField}
                {/* A full flat is let whole, so there's no single room on offer. */}
                {form.propertyType !== "Apartment" && roomTypeField}
                {genderField}
                {/* A family is the whole household, so students vs working professionals doesn't apply. */}
                {form.genderPreference !== "Family" && tenantPreferenceField}
                {contactField}
                {roomCountsField}
                {budgetField}
                {dateField}
                {depositField}
                {furnishingField}
                {nearbyMetroField}
              </div>
              {amenitiesField}
              <PreferencesField selected={selectedPreferences} onToggle={togglePreference} />
              {descriptionField}
              {statusMessage}
              {submitButton}
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

export default function PropertyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream-50" />}>
      <PostListing />
    </Suspense>
  );
}
