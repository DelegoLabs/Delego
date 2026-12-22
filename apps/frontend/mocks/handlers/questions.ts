/**
 * MSW handlers for the product Q&A endpoints.
 *
 * GET  /api/v1/products/:productId/questions
 * POST /api/v1/products/:productId/questions
 * POST /api/v1/products/:productId/questions/:questionId/answers
 */

import { http, HttpResponse } from "msw";
import type { ProductQuestion } from "../../lib/productQuestions";
import { createSeededRandom, seededId } from "../fixtures/faker-lite";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.example.com";

/** In-memory store: productId → questions list. */
const questionsByProductId = new Map<string, ProductQuestion[]>();

export function resetProductQuestions() {
  questionsByProductId.clear();
}

function getOrInit(productId: string): ProductQuestion[] {
  if (!questionsByProductId.has(productId)) {
    // Seed two canned questions so the UI has something to show.
    const rand = createSeededRandom(
      productId.split("").reduce((a, c) => a + c.charCodeAt(0), 0)
    );
    questionsByProductId.set(productId, [
      {
        id: seededId("q", rand),
        productId,
        askerAddress: "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGKQ4ZXKSNM1E3BQTFNXEO",
        questionText: "Does this ship to international addresses?",
        answers: [
          {
            authorAddress: "GDQNY3PBOJOKYZSRMK2S7LHHGWZIUISD4QORETLMXEWXBI7KFZZMKTL3",
            isMerchant: true,
            answerText:
              "Yes, we ship internationally. Delivery takes 7–14 business days.",
            answeredAt: "2026-01-15T10:30:00.000Z",
          },
        ],
        createdAt: "2026-01-14T08:00:00.000Z",
        helpfulCount: 3,
      },
      {
        id: seededId("q", rand),
        productId,
        askerAddress: "GBOVKZBEM2YYLOCDCUXJ4IMRKHN4LCJAE7WEAEA2KF562XFAGDBOB64V",
        questionText: "Is there a warranty included?",
        answers: [],
        createdAt: "2026-01-16T14:00:00.000Z",
        helpfulCount: 1,
      },
    ]);
  }
  return questionsByProductId.get(productId)!;
}

export const questionHandlers = [
  http.get(`${BASE_URL}/api/v1/products/:productId/questions`, ({ params }) => {
    const productId = params.productId as string;
    return HttpResponse.json({ data: getOrInit(productId) });
  }),

  http.post(
    `${BASE_URL}/api/v1/products/:productId/questions`,
    async ({ params, request }) => {
      const productId = params.productId as string;
      const body = (await request.json()) as {
        askerAddress?: string;
        questionText?: string;
      };
      if (!body.questionText?.trim() || !body.askerAddress) {
        return HttpResponse.json(
          { data: null, error: { code: "invalid_input", message: "Missing required fields." } },
          { status: 400 }
        );
      }
      const questions = getOrInit(productId);
      const rand = createSeededRandom(Date.now() % 100000);
      const newQ: ProductQuestion = {
        id: seededId("q", rand),
        productId,
        askerAddress: body.askerAddress,
        questionText: body.questionText.trim(),
        answers: [],
        createdAt: new Date().toISOString(),
        helpfulCount: 0,
      };
      questions.push(newQ);
      return HttpResponse.json({ data: newQ });
    }
  ),

  http.post(
    `${BASE_URL}/api/v1/products/:productId/questions/:questionId/answers`,
    async ({ params, request }) => {
      const productId = params.productId as string;
      const questionId = params.questionId as string;
      const body = (await request.json()) as {
        authorAddress?: string;
        answerText?: string;
      };
      if (!body.answerText?.trim() || !body.authorAddress) {
        return HttpResponse.json(
          { data: null, error: { code: "invalid_input", message: "Missing required fields." } },
          { status: 400 }
        );
      }
      const questions = getOrInit(productId);
      const question = questions.find((q) => q.id === questionId);
      if (!question) {
        return HttpResponse.json(
          { data: null, error: { code: "not_found", message: "Question not found." } },
          { status: 404 }
        );
      }
      const answer = {
        authorAddress: body.authorAddress,
        isMerchant: false,
        answerText: body.answerText.trim(),
        answeredAt: new Date().toISOString(),
      };
      question.answers.push(answer);
      return HttpResponse.json({ data: answer });
    }
  ),
];
