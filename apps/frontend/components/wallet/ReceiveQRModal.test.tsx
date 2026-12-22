import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ReceiveQRModal } from "./ReceiveQRModal";

const toDataURL = vi.fn(
  async (_text: string, _options?: Record<string, unknown>) =>
    "data:image/png;base64,test"
);

vi.mock("qrcode", () => ({
  default: { toDataURL },
}));

const ADDRESS = `G${"A".repeat(55)}`;

describe("ReceiveQRModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <ReceiveQRModal isOpen={false} address={ADDRESS} onClose={() => {}} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders an accessible dialog with a generated QR code", async () => {
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={() => {}} />);

    expect(
      screen.getByRole("dialog", { name: /receive payment/i })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("img", { name: /payment qr code/i })
      ).toBeInTheDocument()
    );
    expect(toDataURL).toHaveBeenCalledWith(
      expect.stringContaining("web+stellar:pay?destination="),
      expect.any(Object)
    );
  });

  it("shows the copyable payment URI and public key", async () => {
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={() => {}} />);

    expect(
      await screen.findByText(/web\+stellar:pay\?destination=/)
    ).toBeInTheDocument();
    expect(screen.getByTitle(ADDRESS)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy payment uri/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy stellar public key/i })
    ).toBeInTheDocument();
  });

  it("adds an optional amount to the URI and regenerates the QR code", async () => {
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={() => {}} />);
    await waitFor(() => expect(toDataURL).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(/amount/i), {
      target: { value: "25.5" },
    });

    await waitFor(() =>
      expect(
        screen.getByText(/web\+stellar:pay\?destination=.*amount=25\.5/)
      ).toBeInTheDocument()
    );
    await waitFor(() => expect(toDataURL).toHaveBeenCalledTimes(2));
    expect(toDataURL.mock.calls[1][0]).toContain("amount=25.5");
  });

  it("validates invalid amounts and hides the QR code", async () => {
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={() => {}} />);
    await waitFor(() =>
      expect(
        screen.getByRole("img", { name: /payment qr code/i })
      ).toBeInTheDocument()
    );

    fireEvent.change(screen.getByLabelText(/amount/i), {
      target: { value: "-4" },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /positive amount/i
    );
    expect(screen.queryByRole("img", { name: /payment qr code/i })).toBeNull();
  });

  it("reports a QR generation failure", async () => {
    toDataURL.mockRejectedValueOnce(new Error("boom"));
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={() => {}} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not generate/i
    );
  });

  it("closes via the close button, Escape, and backdrop", () => {
    const onClose = vi.fn();
    render(<ReceiveQRModal isOpen address={ADDRESS} onClose={onClose} />);

    fireEvent.click(
      screen.getByRole("button", { name: /close receive payment dialog/i })
    );
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);

    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("rejects an invalid Stellar address", () => {
    render(<ReceiveQRModal isOpen address="not-a-key" onClose={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      /valid stellar public key/i
    );
  });
});
