import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationPicker } from "./LocationPicker";

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: unknown }) => <div data-testid="map">{children as never}</div>,
  TileLayer: () => null,
  CircleMarker: () => <span data-testid="pin" />,
  useMapEvents: () => null,
}));

const withPosition = (latitude: number, longitude: number) =>
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude, longitude } }) },
  });

afterEach(() => vi.restoreAllMocks());

describe("LocationPicker", () => {
  it("starts empty: nothing is pinned for the user", () => {
    const onChange = vi.fn();
    render(<LocationPicker id="t" label="Pickup location" value={null} onChange={onChange} />);
    expect(screen.getByText(/Not pinned yet/)).toBeInTheDocument();
    expect(screen.queryByTestId("pin")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("Use my location pins the device's position", () => {
    withPosition(6.90221234567, 79.86123456789);
    const onChange = vi.fn();
    render(<LocationPicker id="t" label="Pickup location" value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Use my location/ }));
    expect(onChange).toHaveBeenCalledWith({ latitude: 6.9022123, longitude: 79.8612346 });
  });

  it("refuses a position outside Sri Lanka", () => {
    withPosition(51.5, -0.12);
    const onChange = vi.fn();
    render(<LocationPicker id="t" label="Pickup location" value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Use my location/ }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("outside Sri Lanka");
  });
});
