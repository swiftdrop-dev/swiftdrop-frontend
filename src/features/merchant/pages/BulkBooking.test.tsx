import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BulkBooking from "./BulkBooking";

const showToast = vi.fn();
vi.mock("../../../components/layout/DashboardLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("../../../components/shared/toastContext", () => ({ useToast: () => ({ showToast }) }));
const api = vi.hoisted(() => ({ getMyProfile: vi.fn(), createBulkOrders: vi.fn() }));
vi.mock("../api/merchant.api", () => ({ merchantApi: api }));

const warehouse = { id: "a", hubName: "Main warehouse", addressLabel: "Main warehouse", addressLine1: "45 Galle Rd", streetAddress: "45 Galle Rd",
  city: "Colombo 03", district: "Colombo", postalCode: "00300", latitude: 6.9, longitude: 79.86, contactPhone: "077", isPrimaryPickup: true };

function fillRow() {
  fireEvent.change(screen.getByPlaceholderText("Amal Perera"), { target: { value: "Amal" } });
  fireEvent.change(screen.getByPlaceholderText("077-XXXXXXX"), { target: { value: "0771234567" } });
  fireEvent.change(screen.getByLabelText("Recipient email, row 1"), { target: { value: "amal@example.test" } });
  fireEvent.change(screen.getByPlaceholderText("12 Main Street"), { target: { value: "12 Temple Rd" } });
  fireEvent.change(screen.getByLabelText("City, row 1"), { target: { value: "Kandy" } });
  fireEvent.change(screen.getByLabelText("District, row 1"), { target: { value: "Kandy" } });
}

beforeEach(() => { showToast.mockReset(); Object.values(api).forEach((f) => f.mockReset()); });

describe("bulk booking (D36)", () => {
  it("sends the merchant's registered pickup address, never a made-up one", async () => {
    api.getMyProfile.mockResolvedValue({ addresses: [warehouse] });
    api.createBulkOrders.mockResolvedValue({ successCount: 1 });
    render(<BulkBooking />);
    expect(await screen.findByText(/Pickup for every parcel: Main warehouse, 45 Galle Rd, Colombo 03, Colombo/)).toBeInTheDocument();
    fillRow();
    fireEvent.click(screen.getByRole("button", { name: /Submit 1 Parcel/ }));
    await waitFor(() => expect(api.createBulkOrders).toHaveBeenCalled());
    const [order] = api.createBulkOrders.mock.calls[0][0];
    expect(order.pickupAddress).toEqual({ street: "45 Galle Rd", city: "Colombo 03", district: "Colombo", postalCode: "00300" });
    expect(order.deliveryAddress).toMatchObject({ street: "12 Temple Rd", city: "Kandy", district: "Kandy" });
  });

  it("will not book without a registered pickup address, and says why", async () => {
    api.getMyProfile.mockResolvedValue({ addresses: [] });
    render(<BulkBooking />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pickup address registered");
    expect(screen.getByRole("button", { name: /Submit 1 Parcel/ })).toBeDisabled();
  });

  it("needs a city and a district on every row", async () => {
    api.getMyProfile.mockResolvedValue({ addresses: [warehouse] });
    render(<BulkBooking />);
    await screen.findByText(/Pickup for every parcel/);
    fillRow();
    fireEvent.change(screen.getByLabelText("District, row 1"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit 1 Parcel/ }));
    expect(showToast).toHaveBeenCalledWith("Please fill all required fields.", "error");
    expect(api.createBulkOrders).not.toHaveBeenCalled();
  });
});
