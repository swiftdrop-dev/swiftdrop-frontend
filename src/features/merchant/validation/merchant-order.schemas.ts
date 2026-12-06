import { z } from "zod";
import { SRI_LANKA_DISTRICTS } from "../../../lib/geo";

const DISTRICTS = new Set(SRI_LANKA_DISTRICTS.map((d) => d.toLowerCase()));
const text = (max: number) =>
  z.string().trim().min(1, "This field is required.").max(max);
const address = z.object({
  street: text(300),
  city: text(100),
  // The district sets the price and the dispatch zone; the API refuses any other value (D20).
  district: text(100).refine((d) => DISTRICTS.has(d.trim().toLowerCase()), "Enter a Sri Lankan district (e.g. Colombo, Kandy, Galle)."),
  postalCode: z.string().max(20).optional().nullable(),
});
export const orderSchema = z.object({
  merchantOrderRef: text(100),
  recipient: z.object({
    name: text(200),
    phone: z
      .string()
      .regex(/^[+0-9() .-]{7,32}$/, "Enter a valid phone number."),
    // Required: the delivery code is emailed to the recipient.
    email: z
      .string()
      .trim()
      .min(1, "Recipient email is required: the delivery code is sent there.")
      .max(254)
      .email("Enter a valid email address."),
  }),
  pickupAddress: address,
  deliveryAddress: address,
  description: text(500),
  weightKg: z
    .number()
    .positive()
    .max(1000)
    .refine(
      (n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-7,
      "Use at most 3 decimal places.",
    ),
  size: z.enum(["XS", "SM", "MD", "LG", "XL"]),
  declaredValue: z
    .number()
    .min(0)
    .max(999999999999.99)
    .refine(
      (n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.001,
      "Use at most 2 decimal places.",
    )
    .optional()
    .nullable(),
  fragile: z.boolean(),
  specialInstructions: z.string().max(1000).optional().nullable(),
  paymentMethod: z.enum(["COD", "ONLINE"]),
});
