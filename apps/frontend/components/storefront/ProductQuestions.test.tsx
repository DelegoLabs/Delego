import { fireEvent, render as rtlRender, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductQuestions } from "./ProductQuestions";
import { formatDate } from "../../lib/intl";
import {
  fetchProductQuestions,
  submitProductAnswer,
  submitProductQuestion,
  type ProductQuestion,
} from "../../lib/productQuestions";

const { wallet } = vi.hoisted(() => ({
  wallet: {
    address: null as string | null,
    status: "disconnected",
    connect: vi.fn(),
  },
}));

vi.mock("../../hooks/useWallet", () => ({ useWallet: () => wallet }));
vi.mock("../../lib/productQuestions", () => ({
  fetchProductQuestions: vi.fn(),
  submitProductQuestion: vi.fn(),
  submitProductAnswer: vi.fn(),
}));

function render(ui: ReactElement, locale = "en") {
  return rtlRender(
    <NextIntlClientProvider locale={locale} messages={{}}>
      {ui}
    </NextIntlClientProvider>
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const question: ProductQuestion = {
  id: "question-1",
  productId: "product-1",
  askerAddress: "GBUYER",
  questionText: "Is this available in blue?",
  answers: [],
  createdAt: "2026-10-20T12:00:00.000Z",
};

describe("ProductQuestions", () => {
  beforeEach(() => {
    wallet.address = null;
    wallet.status = "disconnected";
    wallet.connect.mockReset();
    vi.mocked(fetchProductQuestions).mockResolvedValue([]);
    vi.mocked(submitProductQuestion).mockReset();
    vi.mocked(submitProductAnswer).mockReset();
  });

  it("shows questions and marks only server-verified merchant replies", async () => {
    vi.mocked(fetchProductQuestions).mockResolvedValue([
      {
        ...question,
        answers: [
          {
            authorAddress: "GMERCHANT",
            isMerchant: true,
            answerText: "Yes, blue is in stock.",
            answeredAt: "2026-10-21T12:00:00.000Z",
          },
          {
            authorAddress: "GBUYER2",
            isMerchant: false,
            answerText: "I bought the red one.",
            answeredAt: "2026-10-22T12:00:00.000Z",
          },
        ],
      },
    ]);

    render(
      <ProductQuestions
        productId="product-1"
        productName="Blue Mug"
        merchantAddress="GMERCHANT"
      />
    );

    expect(
      await screen.findByText("Is this available in blue?")
    ).toBeInTheDocument();
    expect(screen.getByText("Yes, blue is in stock.")).toBeInTheDocument();
    expect(screen.getByLabelText("Merchant verified")).toHaveTextContent(
      "Merchant Verified"
    );
    expect(screen.getByText("I bought the red one.")).toBeInTheDocument();
    expect(screen.getAllByText("Merchant Verified")).toHaveLength(1);
  });

  it("submits a customer's question with the connected wallet address", async () => {
    wallet.address = "GBUYER";
    wallet.status = "connected";
    vi.mocked(submitProductQuestion).mockResolvedValue(question);

    render(
      <ProductQuestions
        productId="product-1"
        productName="Blue Mug"
        merchantAddress="GMERCHANT"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Ask a question" }));
    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "Is this available in blue?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit question" }));

    await waitFor(() =>
      expect(submitProductQuestion).toHaveBeenCalledWith("product-1", {
        askerAddress: "GBUYER",
        questionText: "Is this available in blue?",
      })
    );
    expect(
      await screen.findByText("Your question has been submitted.")
    ).toBeInTheDocument();
  });

  it("lets only the connected storefront merchant submit a reply", async () => {
    wallet.address = "GMERCHANT";
    wallet.status = "connected";
    vi.mocked(fetchProductQuestions).mockResolvedValue([question]);
    vi.mocked(submitProductAnswer).mockResolvedValue({
      authorAddress: "GMERCHANT",
      isMerchant: true,
      answerText: "Yes.",
      answeredAt: "2026-10-22T12:00:00.000Z",
    });

    render(
      <ProductQuestions
        productId="product-1"
        productName="Blue Mug"
        merchantAddress="GMERCHANT"
      />
    );
    fireEvent.change(await screen.findByLabelText("Reply as merchant"), {
      target: { value: "Yes." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));

    await waitFor(() =>
      expect(submitProductAnswer).toHaveBeenCalledWith(
        "product-1",
        "question-1",
        {
          authorAddress: "GMERCHANT",
          answerText: "Yes.",
        }
      )
    );
    expect(await screen.findByText("Yes.")).toBeInTheDocument();
  });

  it("asks visitors to connect before posting a question", async () => {
    render(
      <ProductQuestions
        productId="product-1"
        productName="Blue Mug"
        merchantAddress="GMERCHANT"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Ask a question" }));
    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    expect(wallet.connect).toHaveBeenCalledTimes(1);
  });

  it("sorts questions by Newest by default and supports Most Helpful sorting", async () => {
    vi.mocked(fetchProductQuestions).mockResolvedValue([
      {
        id: "q-oldest-helpful",
        productId: "product-1",
        askerAddress: "GBUYER1",
        questionText: "Does it come with a lid?",
        helpfulCount: 12,
        answers: [],
        createdAt: "2026-10-18T12:00:00.000Z",
      },
      {
        id: "q-newest",
        productId: "product-1",
        askerAddress: "GBUYER2",
        questionText: "Is it dishwasher safe?",
        helpfulCount: 1,
        answers: [],
        createdAt: "2026-10-25T12:00:00.000Z",
      },
      {
        id: "q-middle-merchant",
        productId: "product-1",
        askerAddress: "GBUYER3",
        questionText: "What is the capacity?",
        helpfulCount: 5,
        answers: [
          {
            authorAddress: "gmerchant",
            isMerchant: false,
            answerText: "350ml.",
            answeredAt: "2026-10-21T12:00:00.000Z",
          },
        ],
        createdAt: "2026-10-20T12:00:00.000Z",
      },
    ]);

    render(
      <ProductQuestions
        productId="product-1"
        productName="Blue Mug"
        merchantAddress="GMERCHANT"
      />
    );

    expect(
      await screen.findByText("Is it dishwasher safe?")
    ).toBeInTheDocument();

    const getRenderedQuestionTexts = () =>
      screen
        .getAllByRole("listitem")
        .map((item) => item.querySelector("p")?.textContent);

    expect(getRenderedQuestionTexts()).toEqual([
      "Is it dishwasher safe?",
      "What is the capacity?",
      "Does it come with a lid?",
    ]);

    expect(screen.getByTestId("verified-merchant-badge")).toHaveTextContent(
      "Merchant Verified"
    );

    fireEvent.change(screen.getByLabelText("Sort questions"), {
      target: { value: "helpful" },
    });

    expect(getRenderedQuestionTexts()).toEqual([
      "Does it come with a lid?",
      "What is the capacity?",
      "Is it dishwasher safe?",
    ]);
  });

  it("formats question and answer dates using the active locale", async () => {
    const questionDate = "2026-10-20T12:00:00.000Z";
    const answerDate = "2026-10-21T12:00:00.000Z";
    vi.mocked(fetchProductQuestions).mockResolvedValue([
      {
        ...question,
        createdAt: questionDate,
        answers: [
          {
            authorAddress: "GMERCHANT",
            isMerchant: true,
            answerText: "Yes, blue is in stock.",
            answeredAt: answerDate,
          },
        ],
      },
    ]);

    const questionEn = formatDate(new Date(questionDate), "en");
    const questionDe = formatDate(new Date(questionDate), "de");
    const answerEn = formatDate(new Date(answerDate), "en");
    const answerDe = formatDate(new Date(answerDate), "de");
    expect(questionDe).not.toBe(questionEn);
    expect(answerDe).not.toBe(answerEn);

    const props = {
      productId: "product-1",
      productName: "Blue Mug",
      merchantAddress: "GMERCHANT",
    } as const;

    const { unmount } = render(<ProductQuestions {...props} />, "en");
    expect(
      await screen.findByText(new RegExp(escapeRegExp(questionEn)))
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(escapeRegExp(answerEn)))).toBeInTheDocument();
    unmount();

    render(<ProductQuestions {...props} />, "de");
    expect(
      await screen.findByText(new RegExp(escapeRegExp(questionDe)))
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(escapeRegExp(answerDe)))).toBeInTheDocument();
  });
});
