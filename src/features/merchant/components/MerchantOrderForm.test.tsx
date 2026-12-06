import { render, screen, fireEvent, within } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { MerchantOrderForm } from "./MerchantOrderForm";
import { orderSchema } from "../validation/merchant-order.schemas";
import { onboardingSchema, apiKeySchema } from "../validation/merchant.schemas";
it("validates required fields before submitting", async () => {
  const submit = vi.fn();
  render(
    <MerchantOrderForm
      disabled={false}
      locked={false}
      pending={false}
      onSubmit={submit}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Create order" }));
  expect(
    (await screen.findAllByText("This field is required.")).length,
  ).toBeGreaterThan(0);
  expect(submit).not.toHaveBeenCalled();
});
it("keeps unavailable order submission disabled", () => {
  render(
    <MerchantOrderForm
      disabled
      locked={false}
      pending={false}
      onSubmit={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: "Create order" })).toBeDisabled();
});
it("rejects invalid onboarding and unsupported key scopes", () => {
  expect(onboardingSchema.safeParse({}).success).toBe(false);
  expect(
    apiKeySchema.safeParse({ name: "key", scopes: ["admin"] }).success,
  ).toBe(false);
  expect(orderSchema.safeParse({ weightKg: -1 }).success).toBe(false);
});
it("requires a valid recipient email, where the delivery code is sent", () => {
  const base = {
    merchantOrderRef: "R-1",
    recipient: { name: "Nimal", phone: "0771234567", email: "" },
    pickupAddress: { street: "1 Main St", city: "Colombo", district: "Colombo" },
    deliveryAddress: { street: "2 Hill Rd", city: "Kandy", district: "Kandy" },
    description: "Shoes",
    weightKg: 1,
  };
  const missing = orderSchema.safeParse(base);
  expect(missing.success).toBe(false);
  expect(JSON.stringify(missing.error?.issues)).toContain("Recipient email is required");
  expect(orderSchema.safeParse({ ...base, recipient: { ...base.recipient, email: "nope" } }).success).toBe(false);
  const ok = orderSchema.safeParse({ ...base, recipient: { ...base.recipient, email: "nimal@example.test" } });
  expect(JSON.stringify(ok.success ? [] : ok.error.issues)).not.toContain("email");
});
it("shows the recipient email field", () => {
  render(<MerchantOrderForm disabled={false} locked={false} pending={false} onSubmit={vi.fn()} />);
  expect(screen.getByLabelText(/Recipient email/)).toHaveAttribute("type", "email");
});
it("refuses an unknown district, which the API cannot price (D20)", () => {
  const order = {
    merchantOrderRef: "R-2",
    recipient: { name: "Nimal", phone: "0771234567", email: "nimal@example.test" },
    pickupAddress: { street: "1 Main St", city: "Colombo", district: "colombo" },
    deliveryAddress: { street: "2 Hill Rd", city: "Springfield", district: "Springfield" },
    description: "Shoes",
    weightKg: 1,
  };
  const bad = orderSchema.safeParse(order);
  expect(JSON.stringify(bad.error?.issues)).toContain("Enter a Sri Lankan district");
  expect(JSON.stringify(bad.error?.issues)).toContain("deliveryAddress");
  expect(JSON.stringify(bad.error?.issues)).not.toContain("pickupAddress");
});
it("starts with the merchant's registered pickup address, not an invented one (D36)", () => {
  const profile = {
    addresses: [{ id: "a", hubName: "Main", addressLine1: "45 Galle Rd", streetAddress: "45 Galle Rd", city: "Colombo 03",
      district: "Colombo", postalCode: "00300", latitude: 6.9, longitude: 79.86, contactPhone: "077", isPrimaryPickup: true }],
  } as unknown as Parameters<typeof MerchantOrderForm>[0]["profile"];
  render(<MerchantOrderForm profile={profile} disabled={false} locked={false} pending={false} onSubmit={vi.fn()} />);
  const pickup = screen.getByRole("region", { name: "Pickup address" });
  expect(within(pickup).getByLabelText("Street")).toHaveValue("45 Galle Rd");
  expect(within(pickup).getByLabelText("City")).toHaveValue("Colombo 03");
  expect(within(pickup).getByLabelText("District")).toHaveValue("Colombo");
  expect(within(screen.getByRole("region", { name: "Delivery address" })).getByLabelText("District")).toHaveValue("");
});
