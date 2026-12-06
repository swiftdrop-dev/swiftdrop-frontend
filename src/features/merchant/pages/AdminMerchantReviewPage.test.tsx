import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminMerchantReviewPage from "./AdminMerchantReviewPage";
import type { MerchantProfile } from "../types/merchant.types";

const showToast = vi.fn();
vi.mock("../../../components/layout/DashboardLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("../../../components/shared/toastContext", () => ({ useToast: () => ({ showToast }) }));
const admin = vi.hoisted(() => ({
  getMerchants: vi.fn(), getMerchantById: vi.fn(), getAuditLogs: vi.fn(),
  approveMerchant: vi.fn(), rejectMerchant: vi.fn(), verifyDocument: vi.fn(),
}));
vi.mock("../api/merchant.api", () => ({ adminMerchantApi: admin }));

const submitted: MerchantProfile = {
  id: "m-1", userId: "u-1", businessName: "Lanka Shop", registrationNumber: "PV-1", businessType: "PRIVATE_LIMITED",
  status: "SUBMITTED", pricingTier: "STANDARD", primaryContactName: "Nimal", primaryContactPhone: "077",
  primaryContactEmail: "n@shop.lk", contactName: "Nimal", contactPhone: "077", contactEmail: "n@shop.lk",
  pickupStreet: "", pickupCity: "", pickupDistrict: "", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
  addresses: [], apiCredentials: [],
  documents: [{ id: "d-1", documentType: "BUSINESS_REGISTRATION", documentName: "br.pdf", fileUrl: "/api/v1/merchants/onboarding/m-1/documents/d-1/file", verificationStatus: "PENDING" }],
};

const axiosError = (status: number, message: string) =>
  Object.assign(new Error("Request failed"), { isAxiosError: true, response: { status, data: { success: false, message } } });

async function openReview() {
  render(<MemoryRouter><AdminMerchantReviewPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: /Inspect & Review/ }));
  return screen.findByRole("button", { name: "Approve merchant" });
}

beforeEach(() => {
  Object.values(admin).forEach((f) => f.mockReset());
  showToast.mockReset();
  admin.getMerchants.mockResolvedValue({ content: [submitted] });
  admin.getMerchantById.mockResolvedValue(submitted);
  admin.getAuditLogs.mockResolvedValue([]);
});

describe("admin merchant review shows the real result (D32)", () => {
  it("a failed approval is reported as a failure with the server's reason, and nothing says Approved", async () => {
    admin.approveMerchant.mockRejectedValue(axiosError(409, "Only SUBMITTED or UNDER_REVIEW merchants can be approved. Current status: DRAFT"));
    fireEvent.click(await openReview());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Approval failed: Only SUBMITTED or UNDER_REVIEW merchants can be approved");
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining("Approval failed"), "error");
    expect(showToast).not.toHaveBeenCalledWith(expect.anything(), "success");
    expect(screen.queryByText(/Verified and active merchant profile/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve merchant" })).toBeInTheDocument();
  });

  it("a successful approval shows the status the server returned", async () => {
    admin.approveMerchant.mockResolvedValue({ merchant: { ...submitted, status: "APPROVED" } });
    fireEvent.click(await openReview());
    expect(await screen.findByText(/Verified and active merchant profile/)).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith("Lanka Shop is now APPROVED.", "success");
    expect(screen.queryByText(/API Key Issued/i)).not.toBeInTheDocument();
  });

  it("a failed rejection keeps the dialog open with the reason", async () => {
    admin.rejectMerchant.mockRejectedValue(axiosError(403, "Administrator role is required."));
    await openReview();
    fireEvent.click(screen.getByRole("button", { name: "Reject Application" }));
    fireEvent.change(await screen.findByPlaceholderText(/expired or illegible/), { target: { value: "Blurred certificate" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Rejection" }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith("Rejection failed: Administrator role is required.", "error"));
    expect(screen.getByRole("button", { name: "Confirm Rejection" })).toBeInTheDocument();
  });

  it("a document review shows the server's status (VERIFIED), and a failure is not shown as done", async () => {
    admin.verifyDocument.mockResolvedValueOnce({ ...submitted.documents[0], verificationStatus: "VERIFIED" });
    await openReview();
    fireEvent.click(screen.getByRole("button", { name: "Verify br.pdf" }));
    expect(await screen.findByText("VERIFIED")).toBeInTheDocument();
    expect(admin.verifyDocument).toHaveBeenCalledWith("m-1", "d-1", "APPROVED");
  });

  it("a failed document review leaves it PENDING and says why", async () => {
    admin.verifyDocument.mockRejectedValue(axiosError(404, "Document not found"));
    await openReview();
    fireEvent.click(screen.getByRole("button", { name: "Reject br.pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Document review failed: Document not found");
    expect(screen.getByText("PENDING")).toBeInTheDocument();
  });
});

describe("admin merchant review searches and pages on the server (D38)", () => {
  it("sends the search text to the server instead of filtering the loaded page", async () => {
    render(<MemoryRouter><AdminMerchantReviewPage /></MemoryRouter>);
    await screen.findByRole("button", { name: /Inspect & Review/ });
    expect(admin.getMerchants).toHaveBeenLastCalledWith("SUBMITTED", 0, 20, "");
    const older = { ...submitted, id: "m-60", businessName: "Oldest Spice Traders" };
    admin.getMerchants.mockResolvedValue({ content: [older], totalElements: 1 });
    fireEvent.change(screen.getByPlaceholderText(/Search business/), { target: { value: " oldest spice " } });
    expect(await screen.findByText("Oldest Spice Traders")).toBeInTheDocument();
    expect(admin.getMerchants).toHaveBeenLastCalledWith("SUBMITTED", 0, 20, "oldest spice");
    expect(screen.queryByText("Lanka Shop")).not.toBeInTheDocument();
  });

  it("pages through every application", async () => {
    admin.getMerchants.mockResolvedValue({ content: [submitted], totalElements: 54 });
    render(<MemoryRouter><AdminMerchantReviewPage /></MemoryRouter>);
    expect(await screen.findByText(/1–20 of 54 records/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(admin.getMerchants).toHaveBeenLastCalledWith("SUBMITTED", 1, 20, ""));
    fireEvent.click(await screen.findByRole("button", { name: "Pending Review" }));
    await waitFor(() => expect(admin.getMerchants).toHaveBeenLastCalledWith("SUBMITTED", 0, 20, ""));
  });
});
