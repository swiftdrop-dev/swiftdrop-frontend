import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { MerchantOrderTable } from "./MerchantOrderTable";
import type { MerchantOrder } from "../types/merchant-order.types";

const order = (id: string, status: string) =>
  ({
    id, merchantOrderRef: `REF-${id}`, trackingNumber: `SWF-${id}`, status, currency: "LKR", totalFee: 620,
    createdAt: "2026-12-05T10:00:00Z", details: { recipient: { name: "Amal" } },
  }) as unknown as MerchantOrder;

it("shows each order's status as the parcel reports it (D22), old CREATED rows as Pending, unknown names as they are", () => {
  render(
    <MemoryRouter>
      <MerchantOrderTable orders={[order("1", "OUT_FOR_DELIVERY"), order("2", "DELIVERED"), order("3", "CREATED"), order("4", "ON_HOLD")]} />
    </MemoryRouter>,
  );
  const cell = (ref: string) => within(screen.getByRole("row", { name: new RegExp(ref) })).getAllByRole("cell")[3];
  expect(cell("REF-1")).toHaveTextContent("Out for Delivery");
  expect(cell("REF-2")).toHaveTextContent("Delivered");
  expect(cell("REF-3")).toHaveTextContent("Pending");
  expect(cell("REF-4")).toHaveTextContent("ON_HOLD");
});
