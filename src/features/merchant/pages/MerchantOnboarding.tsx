import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useMerchantProfile } from "../hooks/useMerchantProfile";
import { useMerchantIntegration } from "../integration/merchant-integration";
import { MerchantApprovalBanner } from "../components/MerchantApprovalBanner";
import { MerchantRequestState } from "../components/MerchantRequestState";
import { merchantApi } from "../api/merchant.api";
import { LocationPicker } from "../../../components/location/LocationPicker";
import { SRI_LANKA_DISTRICTS, type GeoPoint } from "../../../lib/geo";
import type {
  BusinessType,
  DocumentType,
  MerchantProfile,
  SettlementCycle,
} from "../types/merchant.types";

const EDITABLE = new Set(["DRAFT", "REJECTED"]);

const BUSINESS_TYPES: [BusinessType, string][] = [
  ["PRIVATE_LIMITED", "Private limited company"],
  ["PUBLIC_LIMITED", "Public limited company"],
  ["SOLE_PROPRIETORSHIP", "Sole proprietorship"],
  ["PARTNERSHIP", "Partnership"],
  ["INDIVIDUAL", "Individual"],
  ["RETAIL", "Retail"],
  ["OTHER", "Other"],
];

const DOCUMENT_TYPES: [DocumentType, string][] = [
  ["BUSINESS_REGISTRATION", "Business registration certificate"],
  ["TAX_CERTIFICATE", "Tax registration certificate"],
  ["DIRECTOR_NIC_PASSPORT", "Director NIC or passport"],
  ["BANK_PASSBOOK", "Bank passbook or statement"],
  ["UTILITY_BILL", "Utility bill (proof of address)"],
];

const SETTLEMENT_CYCLES: [SettlementCycle, string][] = [
  ["DAILY", "Daily"],
  ["WEEKLY", "Weekly"],
  ["BIWEEKLY", "Every two weeks"],
  ["MONTHLY", "Monthly"],
];

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** The server's own explanation (merchant-service answers with fixed messages and per-field errors). */
function onboardingError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as
      | { message?: unknown; data?: unknown }
      | undefined;
    const fields =
      body?.data && typeof body.data === "object"
        ? Object.values(body.data as Record<string, unknown>).filter(
            (v): v is string => typeof v === "string",
          )
        : [];
    if (fields.length) return fields.join(" ");
    if (typeof body?.message === "string" && body.message.trim())
      return body.message;
    if (!error.response)
      return "The server could not be reached. Check your connection and try again.";
    return `The request failed (${error.response.status}). Please try again.`;
  }
  return error instanceof Error ? error.message : "The request failed. Please try again.";
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

function Step({ n, title, done, locked, children }: {
  n: number; title: string; done: boolean; locked?: boolean; children: ReactNode;
}) {
  return (
    <section className="card card-body" aria-labelledby={`step-${n}`} style={{ marginBottom: 16, opacity: locked ? 0.6 : 1 }}>
      <h2 id={`step-${n}`} style={{ fontSize: 17, display: "flex", gap: 8, alignItems: "center" }}>
        <span aria-hidden="true">{done ? "✓" : `${n}.`}</span> {title}
        <span className="sr-only">{done ? "(done)" : locked ? "(complete the earlier steps first)" : ""}</span>
      </h2>
      {locked ? <p style={{ color: "var(--text-muted)" }}>Complete the earlier steps first.</p> : children}
    </section>
  );
}

function Alert({ message }: { message: string | null }) {
  return message ? <p role="alert" className="text-danger">{message}</p> : null;
}

function BusinessStep({ disabled, onSaved }: { disabled: boolean; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({
    businessName: "", registrationNumber: "", businessType: "PRIVATE_LIMITED" as BusinessType,
    contactName: "", contactEmail: "", contactPhone: "",
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await merchantApi.register({
        businessName: form.businessName.trim(),
        registrationNumber: form.registrationNumber.trim(),
        businessType: form.businessType,
        contactName: form.contactName.trim(),
        contactEmail: form.contactEmail.trim().toLowerCase(),
        contactPhone: form.contactPhone.trim(),
      });
      await onSaved();
    } catch (cause) {
      setError(onboardingError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <Field id="ob-business" label="Business name"><input id="ob-business" className="form-input" required maxLength={255} value={form.businessName} onChange={set("businessName")} disabled={disabled} /></Field>
        <Field id="ob-reg" label="Registration number"><input id="ob-reg" className="form-input" required maxLength={100} value={form.registrationNumber} onChange={set("registrationNumber")} disabled={disabled} /></Field>
        <Field id="ob-type" label="Business type">
          <select id="ob-type" className="form-input" value={form.businessType} onChange={set("businessType")} disabled={disabled}>
            {BUSINESS_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field id="ob-contact-name" label="Contact name"><input id="ob-contact-name" className="form-input" required value={form.contactName} onChange={set("contactName")} disabled={disabled} /></Field>
        <Field id="ob-contact-email" label="Contact email"><input id="ob-contact-email" type="email" className="form-input" required value={form.contactEmail} onChange={set("contactEmail")} disabled={disabled} /></Field>
        <Field id="ob-contact-phone" label="Contact phone"><input id="ob-contact-phone" type="tel" className="form-input" required value={form.contactPhone} onChange={set("contactPhone")} disabled={disabled} /></Field>
      </div>
      <Alert message={error} />
      <button className="btn btn-primary" type="submit" disabled={disabled || pending}>
        {pending ? "Saving…" : "Save business details"}
      </button>
    </form>
  );
}

function AddressStep({ profile, disabled, onSaved }: { profile: MerchantProfile; disabled: boolean; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({
    addressLabel: "", street: "", city: "", district: "", postalCode: "",
    contactPhone: profile.primaryContactPhone || "",
  });
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!point) {
      setError("Pin the pickup location on the map or use your location. Couriers are sent to that point.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await merchantApi.addAddress(profile.id, {
        hubName: form.addressLabel.trim(),
        addressLabel: form.addressLabel.trim(),
        addressLine1: form.street.trim(),
        streetAddress: form.street.trim(),
        city: form.city.trim(),
        district: form.district,
        postalCode: form.postalCode.trim() || undefined,
        latitude: point.latitude,
        longitude: point.longitude,
        contactPhone: form.contactPhone.trim(),
        isPrimaryPickup: profile.addresses.length === 0,
      });
      await onSaved();
    } catch (cause) {
      setError(onboardingError(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {profile.addresses.length > 0 && (
        <ul aria-label="Saved pickup addresses">
          {profile.addresses.map((a) => (
            <li key={a.id}>
              <strong>{a.addressLabel || a.hubName}</strong>: {a.streetAddress || a.addressLine1}, {a.city}, {a.district}
              {a.isPrimaryPickup ? " (primary pickup)" : ""}
            </li>
          ))}
        </ul>
      )}
      {profile.addresses.length === 0 && (
        <form onSubmit={submit}>
          <div className="form-grid">
            <Field id="ob-addr-label" label="Address name"><input id="ob-addr-label" className="form-input" required maxLength={100} placeholder="e.g. Main warehouse" value={form.addressLabel} onChange={set("addressLabel")} disabled={disabled} /></Field>
            <Field id="ob-pickup-street" label="Pickup street"><input id="ob-pickup-street" className="form-input" required maxLength={500} value={form.street} onChange={set("street")} disabled={disabled} /></Field>
            <Field id="ob-pickup-city" label="Pickup city"><input id="ob-pickup-city" className="form-input" required maxLength={100} value={form.city} onChange={set("city")} disabled={disabled} /></Field>
            <Field id="ob-pickup-district" label="Pickup district">
              <select id="ob-pickup-district" className="form-input" required value={form.district} onChange={set("district")} disabled={disabled}>
                <option value="">Choose a district</option>
                {SRI_LANKA_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
            <Field id="ob-postal" label="Postal code (optional)"><input id="ob-postal" className="form-input" maxLength={20} value={form.postalCode} onChange={set("postalCode")} disabled={disabled} /></Field>
            <Field id="ob-pickup-phone" label="Pickup contact phone"><input id="ob-pickup-phone" type="tel" className="form-input" required maxLength={32} value={form.contactPhone} onChange={set("contactPhone")} disabled={disabled} /></Field>
          </div>
          <LocationPicker id="ob-pickup-location" label="Pickup location" value={point} onChange={setPoint} disabled={disabled} />
          <Alert message={error} />
          <button className="btn btn-primary" type="submit" disabled={disabled || pending} style={{ marginTop: 12 }}>
            {pending ? "Saving…" : "Save pickup address"}
          </button>
        </form>
      )}
    </>
  );
}

function BankStep({ profile, disabled, onSaved }: { profile: MerchantProfile; disabled: boolean; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(!profile.bankAccount);
  const [form, setForm] = useState({
    bankName: "", branchName: "", accountNumber: "", accountHolderName: "", settlementCycle: "WEEKLY" as SettlementCycle,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await merchantApi.setBankAccount(profile.id, {
        bankName: form.bankName.trim(),
        branchName: form.branchName.trim(),
        accountNumber: form.accountNumber.replace(/\s+/g, ""),
        accountHolderName: form.accountHolderName.trim(),
        settlementCycle: form.settlementCycle,
      });
      setEditing(false);
      await onSaved();
    } catch (cause) {
      setError(onboardingError(cause));
    } finally {
      setPending(false);
    }
  }

  const bank = profile.bankAccount;
  if (bank && !editing)
    return (
      <p>
        {bank.bankName}, {bank.branchName} · {bank.maskedAccountNumber || "account saved"} · {bank.accountHolderName}{" "}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)} disabled={disabled}>Change</button>
      </p>
    );
  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <Field id="ob-bank" label="Bank name"><input id="ob-bank" className="form-input" required maxLength={150} value={form.bankName} onChange={set("bankName")} disabled={disabled} /></Field>
        <Field id="ob-branch" label="Branch name"><input id="ob-branch" className="form-input" required maxLength={150} value={form.branchName} onChange={set("branchName")} disabled={disabled} /></Field>
        <Field id="ob-account" label="Account number"><input id="ob-account" className="form-input" required maxLength={50} inputMode="numeric" autoComplete="off" value={form.accountNumber} onChange={set("accountNumber")} disabled={disabled} /></Field>
        <Field id="ob-holder" label="Account holder name"><input id="ob-holder" className="form-input" required maxLength={255} value={form.accountHolderName} onChange={set("accountHolderName")} disabled={disabled} /></Field>
        <Field id="ob-cycle" label="Settlement cycle">
          <select id="ob-cycle" className="form-input" value={form.settlementCycle} onChange={set("settlementCycle")} disabled={disabled}>
            {SETTLEMENT_CYCLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </div>
      <Alert message={error} />
      <button className="btn btn-primary" type="submit" disabled={disabled || pending}>{pending ? "Saving…" : "Save bank account"}</button>
    </form>
  );
}

function DocumentsStep({ profile, disabled, onSaved }: { profile: MerchantProfile; disabled: boolean; onSaved: () => Promise<void> }) {
  const [type, setType] = useState<DocumentType>("BUSINESS_REGISTRATION");
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choose the document file to upload.");
    if (!DOCUMENT_MIME_TYPES.includes(file.type)) return setError("Upload a PDF, JPEG or PNG file.");
    if (file.size > MAX_DOCUMENT_BYTES) return setError("The document is larger than 5 MB.");
    setPending(true);
    setError(null);
    try {
      await merchantApi.uploadDocumentFile(profile.id, type, file);
      setFile(null);
      setInputKey((k) => k + 1);
      await onSaved();
    } catch (cause) {
      setError(onboardingError(cause));
    } finally {
      setPending(false);
    }
  }

  const label = (t: string) => DOCUMENT_TYPES.find(([v]) => v === t)?.[1] ?? t;
  return (
    <>
      {profile.documents.length > 0 && (
        <ul aria-label="Uploaded documents">
          {profile.documents.map((d) => (
            <li key={d.id}>{label(d.documentType)}: {d.fileName || d.documentName} ({d.verificationStatus})</li>
          ))}
        </ul>
      )}
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field id="ob-doc-type" label="Document type">
            <select id="ob-doc-type" className="form-input" value={type} onChange={(e) => setType(e.target.value as DocumentType)} disabled={disabled}>
              {DOCUMENT_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field id="ob-doc-file" label="Document file (PDF, JPEG or PNG, up to 5 MB)">
            <input key={inputKey} id="ob-doc-file" type="file" className="form-input" accept="application/pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={disabled} />
          </Field>
        </div>
        <Alert message={error} />
        <button className="btn btn-primary" type="submit" disabled={disabled || pending || !file}>{pending ? "Uploading…" : "Upload document"}</button>
      </form>
    </>
  );
}

export default function MerchantOnboarding() {
  const api = useMerchantIntegration();
  const profileQuery = useMerchantProfile();
  const cache = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const disabled = !api.managementReady;
  const profile = profileQuery.data ?? null;

  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["merchant", api.accountId, "profile"] });
  };

  async function submitForReview() {
    if (!profile) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await merchantApi.submitForReview(profile.id);
      await refresh();
    } catch (cause) {
      setSubmitError(onboardingError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  const editable = !profile || EDITABLE.has(profile.status);
  const hasAddress = !!profile && profile.addresses.length > 0;
  const hasBank = !!profile?.bankAccount;
  const hasDocuments = !!profile && profile.documents.length > 0;

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Merchant onboarding</h1>
        <p>Register your business, add your pickup address, settlement account and documents, then submit for review.</p>
      </div>
      <MerchantRequestState loading={profileQuery.isFetching && !profileQuery.data} error={profileQuery.error}>
        {profile && !editable ? (
          <>
            <MerchantApprovalBanner profile={profile} />
            <Link className="btn btn-secondary" to="/merchant/profile">View profile</Link>
          </>
        ) : (
          <>
            {profile?.status === "REJECTED" && <MerchantApprovalBanner profile={profile} />}
            <Step n={1} title="Business details" done={!!profile}>
              {profile ? (
                <p>{profile.businessName} · {profile.registrationNumber} · {profile.primaryContactName} ({profile.primaryContactEmail})</p>
              ) : (
                <BusinessStep disabled={disabled} onSaved={refresh} />
              )}
            </Step>
            <Step n={2} title="Pickup address" done={hasAddress} locked={!profile}>
              {profile && <AddressStep profile={profile} disabled={disabled} onSaved={refresh} />}
            </Step>
            <Step n={3} title="Settlement bank account" done={hasBank} locked={!profile}>
              {profile && <BankStep profile={profile} disabled={disabled} onSaved={refresh} />}
            </Step>
            <Step n={4} title="KYC documents" done={hasDocuments} locked={!profile}>
              {profile && <DocumentsStep profile={profile} disabled={disabled} onSaved={refresh} />}
            </Step>
            <Step n={5} title="Submit for review" done={false} locked={!profile}>
              <p>An administrator reviews your application. You can create API keys and orders once it is approved.</p>
              <Alert message={submitError} />
              <button className="btn btn-primary" type="button" onClick={() => void submitForReview()}
                disabled={disabled || submitting || !hasAddress || !hasBank || !hasDocuments}>
                {submitting ? "Submitting…" : "Submit for review"}
              </button>
              {!(hasAddress && hasBank && hasDocuments) && (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Add a pickup address, a bank account and at least one document first.</p>
              )}
            </Step>
          </>
        )}
      </MerchantRequestState>
    </>
  );
}
