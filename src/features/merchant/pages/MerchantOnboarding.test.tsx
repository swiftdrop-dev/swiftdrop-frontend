import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MerchantOnboarding from "./MerchantOnboarding";
import { merchantTestWrapper } from "../test-utils";
import { previewIntegration, type MerchantIntegration } from "../integration/merchant-integration";
import type { MerchantProfile } from "../types/merchant.types";

const api = vi.hoisted(() => ({
  register: vi.fn(), addAddress: vi.fn(), setBankAccount: vi.fn(), uploadDocumentFile: vi.fn(), submitForReview: vi.fn(),
}));
vi.mock("../api/merchant.api", () => ({ merchantApi: api }));
// The real picker draws a Leaflet map; here a button stands in for tapping it.
vi.mock("../../../components/location/LocationPicker", () => ({
  LocationPicker: ({ onChange, label }: { onChange: (p: { latitude: number; longitude: number }) => void; label: string }) => (
    <button type="button" onClick={() => onChange({ latitude: 6.9022, longitude: 79.8612 })}>Pin {label}</button>
  ),
}));

const draft = (over: Partial<MerchantProfile> = {}): MerchantProfile => ({
  id: "m-1", userId: "u-1", businessName: "Lanka Shop", registrationNumber: "PV-1", businessType: "PRIVATE_LIMITED",
  status: "DRAFT", pricingTier: "STANDARD", primaryContactName: "Nimal", primaryContactPhone: "0771234567",
  primaryContactEmail: "nimal@shop.lk", contactName: "Nimal", contactPhone: "0771234567", contactEmail: "nimal@shop.lk",
  pickupStreet: "", pickupCity: "", pickupDistrict: "", createdAt: "", updatedAt: "",
  addresses: [], documents: [], apiCredentials: [], ...over,
});

function live(profile: MerchantProfile | null): MerchantIntegration {
  const base = previewIntegration("new");
  return { ...base, mode: "live", accountId: "live-test", managementReady: true, profile: { ...base.profile, get: async () => profile } };
}

const axiosError = (status: number, data: unknown) =>
  Object.assign(new Error("Request failed"), { isAxiosError: true, response: { status, data } });

beforeEach(() => Object.values(api).forEach((f) => f.mockReset().mockResolvedValue({})));

describe("merchant onboarding (D34)", () => {
  it("shows the business form, disabled in the preview", async () => {
    const { Wrapper } = merchantTestWrapper(previewIntegration("new"));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    expect(await screen.findByLabelText("Business name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save business details" })).toBeDisabled();
  });

  it("shows the review status instead of the steps once submitted", async () => {
    const { Wrapper } = merchantTestWrapper(previewIntegration("pending"));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    expect(await screen.findByText("PENDING")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit for review" })).not.toBeInTheDocument();
  });

  it("saves the pickup address exactly as typed, with the pinned location (D33)", async () => {
    const { Wrapper } = merchantTestWrapper(live(draft()));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    fireEvent.change(await screen.findByLabelText("Address name"), { target: { value: "Main warehouse" } });
    fireEvent.change(screen.getByLabelText("Pickup street"), { target: { value: "45 Galle Rd" } });
    fireEvent.change(screen.getByLabelText("Pickup city"), { target: { value: "Colombo 03" } });
    fireEvent.change(screen.getByLabelText("Pickup district"), { target: { value: "Colombo" } });

    fireEvent.click(screen.getByRole("button", { name: "Save pickup address" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Pin the pickup location/);
    expect(api.addAddress).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Pin Pickup location" }));
    fireEvent.click(screen.getByRole("button", { name: "Save pickup address" }));
    await waitFor(() => expect(api.addAddress).toHaveBeenCalledWith("m-1", expect.objectContaining({
      addressLabel: "Main warehouse", streetAddress: "45 Galle Rd", city: "Colombo 03", district: "Colombo",
      latitude: 6.9022, longitude: 79.8612, contactPhone: "0771234567", isPrimaryPickup: true,
    })));
  });

  it("uploads a document file, and refuses other file types before sending", async () => {
    const { Wrapper } = merchantTestWrapper(live(draft()));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    const input = await screen.findByLabelText(/Document file/);
    fireEvent.change(screen.getByLabelText("Document type"), { target: { value: "TAX_CERTIFICATE" } });

    fireEvent.change(input, { target: { files: [new File(["hello"], "notes.txt", { type: "text/plain" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload document" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Upload a PDF, JPEG or PNG file.");
    expect(api.uploadDocumentFile).not.toHaveBeenCalled();

    const pdf = new File(["%PDF-1.7"], "tin.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Document file/), { target: { files: [pdf] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload document" }));
    await waitFor(() => expect(api.uploadDocumentFile).toHaveBeenCalledWith("m-1", "TAX_CERTIFICATE", pdf));
  });

  it("only offers Submit when address, bank account and a document are in, and shows a refusal as an error", async () => {
    const complete = draft({
      addresses: [{ id: "a", hubName: "Main", addressLabel: "Main", addressLine1: "45 Galle Rd", streetAddress: "45 Galle Rd", city: "Colombo", district: "Colombo", latitude: 6.9, longitude: 79.86, contactPhone: "077", isPrimaryPickup: true }],
      bankAccount: { id: "b", bankName: "BOC", branchName: "Fort", maskedAccountNumber: "****7890", accountHolderName: "Lanka Shop", settlementCycle: "WEEKLY", isVerified: false },
      documents: [{ id: "d", documentType: "BUSINESS_REGISTRATION", documentName: "br.pdf", fileName: "br.pdf", fileUrl: "/f", verificationStatus: "PENDING" }],
    });
    api.submitForReview.mockRejectedValue(axiosError(409, { success: false, message: "Only DRAFT or REJECTED merchants can submit for verification. Current status: SUBMITTED" }));
    const { Wrapper } = merchantTestWrapper(live(complete));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    const submit = await screen.findByRole("button", { name: "Submit for review" });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    const step = screen.getByRole("region", { name: /Submit for review/ });
    expect(await within(step).findByRole("alert")).toHaveTextContent("Current status: SUBMITTED");
  });

  it("keeps Submit disabled while a step is missing", async () => {
    const { Wrapper } = merchantTestWrapper(live(draft()));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    expect(await screen.findByRole("button", { name: "Submit for review" })).toBeDisabled();
  });

  it("shows the server's field messages when saving the bank account fails", async () => {
    api.setBankAccount.mockRejectedValue(axiosError(400, { success: false, message: "Validation failed", data: { accountNumber: "Account number is required" } }));
    const { Wrapper } = merchantTestWrapper(live(draft()));
    render(<MerchantOnboarding />, { wrapper: Wrapper });
    for (const [l, v] of [["Bank name", "BOC"], ["Branch name", "Fort"], ["Account number", "1"], ["Account holder name", "Shop"]])
      fireEvent.change(await screen.findByLabelText(l), { target: { value: v } });
    fireEvent.click(screen.getByRole("button", { name: "Save bank account" }));
    const step = screen.getByRole("region", { name: /Settlement bank account/ });
    expect(await within(step).findByRole("alert")).toHaveTextContent("Account number is required");
  });
});
