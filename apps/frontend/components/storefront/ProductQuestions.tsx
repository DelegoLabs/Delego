"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";
import { useWallet } from "../../hooks/useWallet";
import { formatDate } from "../../lib/intl";
import {
  fetchProductQuestions,
  submitProductAnswer,
  submitProductQuestion,
  type ProductAnswer,
  type ProductQuestion,
} from "../../lib/productQuestions";

const QUESTION_MAX_LENGTH = 500;
const ANSWER_MAX_LENGTH = 1000;

export type QuestionSortOption = "newest" | "helpful";

function parseTimestamp(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function isMerchantVerifiedAnswer(
  answer: ProductAnswer,
  merchantAddress: string
): boolean {
  return (
    answer.isMerchant ||
    Boolean(
      merchantAddress &&
        answer.authorAddress.toUpperCase() === merchantAddress.toUpperCase()
    )
  );
}

export interface ProductQuestionsProps {
  productId: string;
  productName: string;
  merchantAddress: string;
}

export function ProductQuestions({
  productId,
  productName,
  merchantAddress,
}: ProductQuestionsProps) {
  const locale = useLocale();
  const askFormId = useId();
  const sortSelectId = useId();
  const { address, status, connect } = useWallet();
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [sortBy, setSortBy] = useState<QuestionSortOption>("newest");
  const [loading, setLoading] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [answerText, setAnswerText] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isMerchant = Boolean(
    address &&
      merchantAddress &&
      address.toUpperCase() === merchantAddress.toUpperCase()
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchProductQuestions(productId)
      .then((items) => {
        if (!cancelled) setQuestions(items);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load product questions."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function handleQuestionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = questionText.trim();
    if (!address || !text || text.length > QUESTION_MAX_LENGTH) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await submitProductQuestion(productId, {
        askerAddress: address,
        questionText: text,
      });
      setQuestions((current) => [...current, created]);
      setQuestionText("");
      setAskOpen(false);
      setNotice("Your question has been submitted.");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not submit your question."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAnswerSubmit(
    event: FormEvent<HTMLFormElement>,
    question: ProductQuestion
  ) {
    event.preventDefault();
    const text = answerText[question.id]?.trim() ?? "";
    if (!address || !isMerchant || !text || text.length > ANSWER_MAX_LENGTH)
      return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const answer = await submitProductAnswer(productId, question.id, {
        authorAddress: address,
        answerText: text,
      });
      setQuestions((current) =>
        current.map((item) =>
          item.id === question.id
            ? { ...item, answers: [...item.answers, answer] }
            : item
        )
      );
      setAnswerText((current) => ({ ...current, [question.id]: "" }));
      setNotice("Your answer has been submitted.");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not submit your answer."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const sortedQuestions = useMemo(() => {
    const items = [...questions];
    items.sort((a, b) => {
      if (sortBy === "helpful") {
        const helpfulDiff = (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0);
        if (helpfulDiff !== 0) return helpfulDiff;

        const aHasMerchantAnswer = a.answers.some((answer) =>
          isMerchantVerifiedAnswer(answer, merchantAddress)
        );
        const bHasMerchantAnswer = b.answers.some((answer) =>
          isMerchantVerifiedAnswer(answer, merchantAddress)
        );
        if (aHasMerchantAnswer !== bHasMerchantAnswer) {
          return bHasMerchantAnswer ? 1 : -1;
        }

        const answerCountDiff = b.answers.length - a.answers.length;
        if (answerCountDiff !== 0) return answerCountDiff;
      }

      return parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt);
    });
    return items;
  }, [questions, sortBy, merchantAddress]);

  function renderAnswer(answer: ProductAnswer, index: number) {
    const isVerifiedMerchant = isMerchantVerifiedAnswer(
      answer,
      merchantAddress
    );

    return (
      <div
        key={`${answer.authorAddress}-${answer.answeredAt}-${index}`}
        style={{
          marginTop: "0.5rem",
          paddingLeft: "0.75rem",
          borderLeft: isVerifiedMerchant
            ? "3px solid #059669"
            : "2px solid #d1d5db",
        }}
      >
        <p style={{ margin: 0 }}>{answer.answerText}</p>
        <small style={{ color: "#6b7280" }}>
          {answer.authorAddress.slice(0, 6)}…{answer.authorAddress.slice(-4)}
          {isVerifiedMerchant && (
            <span
              aria-label="Merchant verified"
              data-testid="verified-merchant-badge"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.25rem",
                marginLeft: "0.5rem",
                padding: "0.125rem 0.5rem",
                borderRadius: "9999px",
                border: "1px solid #a7f3d0",
                background: "#ecfdf5",
                color: "#047857",
                fontWeight: 700,
              }}
            >
              <span aria-hidden="true">✓</span>
              Merchant Verified
            </span>
          )}
          {answer.answeredAt &&
            ` · ${formatDate(new Date(answer.answeredAt), locale)}`}
        </small>
      </div>
    );
  }

  return (
    <section
      aria-labelledby={`product-questions-${productId}`}
      style={{
        display: "grid",
        gap: "0.75rem",
        borderTop: "1px solid #e5e7eb",
        paddingTop: "0.75rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.5rem",
        }}
      >
        <h3
          id={`product-questions-${productId}`}
          style={{ margin: 0, fontSize: "0.95rem" }}
        >
          Questions &amp; Answers
          {questions.length > 0 ? ` (${questions.length})` : ""}
        </h3>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            flexWrap: "wrap",
          }}
        >
          <label
            htmlFor={sortSelectId}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.375rem",
              fontSize: "0.85rem",
              color: "#4b5563",
            }}
          >
            Sort by
            <select
              id={sortSelectId}
              aria-label="Sort questions"
              value={sortBy}
              onChange={(event) =>
                setSortBy(event.target.value as QuestionSortOption)
              }
              style={{
                padding: "0.25rem 0.5rem",
                borderRadius: "0.375rem",
                border: "1px solid #d1d5db",
                background: "#ffffff",
                color: "#111827",
                fontSize: "0.85rem",
              }}
            >
              <option value="newest">Newest</option>
              <option value="helpful">Most Helpful</option>
            </select>
          </label>
          <button
            type="button"
            aria-expanded={askOpen}
            aria-controls={askFormId}
            onClick={() => {
              setAskOpen((open) => !open);
              setError(null);
            }}
            style={{
              border: 0,
              background: "none",
              color: "#2563eb",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Ask a question
          </button>
        </div>
      </div>

      {askOpen && (
        <div
          id={askFormId}
          role="dialog"
          aria-label={`Ask about ${productName}`}
        >
          {address ? (
            <form
              onSubmit={handleQuestionSubmit}
              style={{ display: "grid", gap: "0.5rem" }}
            >
              <label htmlFor={`${askFormId}-question`}>Your question</label>
              <textarea
                id={`${askFormId}-question`}
                value={questionText}
                onChange={(event) => setQuestionText(event.target.value)}
                maxLength={QUESTION_MAX_LENGTH}
                required
                rows={3}
              />
              <small>
                {questionText.length}/{QUESTION_MAX_LENGTH}
              </small>
              <button
                type="submit"
                disabled={submitting || !questionText.trim()}
              >
                {submitting ? "Submitting…" : "Submit question"}
              </button>
            </form>
          ) : (
            <div>
              <p>Connect your Stellar wallet to ask a question.</p>
              <button
                type="button"
                onClick={() => void connect()}
                disabled={status === "connecting"}
              >
                {status === "connecting" ? "Connecting…" : "Connect wallet"}
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" style={{ margin: 0, color: "#b91c1c" }}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" style={{ margin: 0 }}>
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Loading questions…</p>
      ) : questions.length === 0 ? (
        <p>No questions yet. Be the first to ask about this product.</p>
      ) : (
        <ul
          style={{
            display: "grid",
            gap: "0.75rem",
            listStyle: "none",
            margin: 0,
            padding: 0,
          }}
        >
          {sortedQuestions.map((question) => (
            <li
              key={question.id}
              style={{
                padding: "0.75rem",
                borderRadius: "0.5rem",
                background: "#f9fafb",
              }}
            >
              <p style={{ margin: 0, fontWeight: 600 }}>
                {question.questionText}
              </p>
              <small style={{ color: "#6b7280" }}>
                Asked by {question.askerAddress.slice(0, 6)}…
                {question.askerAddress.slice(-4)}
                {question.createdAt &&
                  ` · ${formatDate(new Date(question.createdAt), locale)}`}
              </small>
              {question.answers.map(renderAnswer)}
              {isMerchant && (
                <form
                  onSubmit={(event) => void handleAnswerSubmit(event, question)}
                  style={{
                    display: "grid",
                    gap: "0.5rem",
                    marginTop: "0.75rem",
                  }}
                >
                  <label htmlFor={`${askFormId}-answer-${question.id}`}>
                    Reply as merchant
                  </label>
                  <textarea
                    id={`${askFormId}-answer-${question.id}`}
                    value={answerText[question.id] ?? ""}
                    onChange={(event) =>
                      setAnswerText((current) => ({
                        ...current,
                        [question.id]: event.target.value,
                      }))
                    }
                    maxLength={ANSWER_MAX_LENGTH}
                    required
                    rows={2}
                  />
                  <button
                    type="submit"
                    disabled={submitting || !answerText[question.id]?.trim()}
                  >
                    {submitting ? "Submitting…" : "Submit answer"}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
