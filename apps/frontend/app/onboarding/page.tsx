"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { StroopsInput } from "@delegolabs/ui";
import { OnboardingStep } from "../../components/onboarding/OnboardingStep";
import { StepIndicator } from "../../components/onboarding/StepIndicator";
import { WalletConnectButton } from "../../components/wallet/public";
import {
  DEFAULT_ONBOARDING_LIMITS,
  readOnboardingLimits,
  writeOnboardingLimits,
  type OnboardingSpendingLimits,
} from "../../lib/onboardingLimits";

const STEP_KEYS = ["welcome", "wallet", "limits", "complete"] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const [currentStep, setCurrentStep] = useState(0);
  const [limits, setLimits] = useState<OnboardingSpendingLimits>({
    ...DEFAULT_ONBOARDING_LIMITS,
  });

  useEffect(() => {
    setLimits(readOnboardingLimits());
  }, []);

  const steps = STEP_KEYS.map((key) => ({
    title: t(`steps.${key}.title`),
    description: t(`steps.${key}.description`),
  }));

  const perTransactionLimit = BigInt(limits.maxPerTransactionStroops);
  const dailyLimit = BigInt(limits.dailyLimitStroops);
  const limitsValid =
    perTransactionLimit > 0n && dailyLimit >= perTransactionLimit;

  const completeOnboarding = () => {
    writeOnboardingLimits(limits);
    localStorage.setItem("delego_onboarding_complete", "true");
    router.push("/");
  };

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      completeOnboarding();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    completeOnboarding();
  };

  return (
    <div className="onboarding-page">
      <StepIndicator currentStep={currentStep} totalSteps={steps.length} />

      <OnboardingStep
        stepIndex={currentStep}
        totalSteps={steps.length}
        title={steps[currentStep].title}
        description={steps[currentStep].description}
        onNext={handleNext}
        onBack={currentStep > 0 ? handleBack : undefined}
        onSkip={currentStep < steps.length - 1 ? handleSkip : undefined}
        isLast={currentStep === steps.length - 1}
        nextDisabled={currentStep === 2 && !limitsValid}
      >
        {currentStep === 0 && (
          <div className="onboarding-welcome">
            <p>{t("steps.welcome.body")}</p>
          </div>
        )}
        {currentStep === 1 && (
          <div className="onboarding-wallet">
            <p>{t("steps.wallet.body")}</p>
            <WalletConnectButton />
          </div>
        )}
        {currentStep === 2 && (
          <div className="onboarding-limits">
            <p>{t("steps.limits.body")}</p>
            <div className="onboarding-limit-field">
              <label htmlFor="onboarding-per-transaction-limit">
                {t("steps.limits.perTransactionLabel")}
              </label>
              <p
                id="onboarding-per-transaction-limit-hint"
                className="onboarding-limit-hint"
              >
                {t("steps.limits.perTransactionHint")}
              </p>
              <StroopsInput
                id="onboarding-per-transaction-limit"
                aria-label={t("steps.limits.perTransactionLabel")}
                aria-describedby="onboarding-per-transaction-limit-hint"
                value={perTransactionLimit}
                onChange={(value) =>
                  setLimits((prev) => ({
                    ...prev,
                    maxPerTransactionStroops: value.toString(),
                  }))
                }
                style={{ width: "100%" }}
              />
            </div>
            <div className="onboarding-limit-field">
              <label htmlFor="onboarding-daily-limit">
                {t("steps.limits.dailyLabel")}
              </label>
              <p
                id="onboarding-daily-limit-hint"
                className="onboarding-limit-hint"
              >
                {t("steps.limits.dailyHint")}
              </p>
              <StroopsInput
                id="onboarding-daily-limit"
                aria-label={t("steps.limits.dailyLabel")}
                aria-describedby="onboarding-daily-limit-hint"
                value={dailyLimit}
                onChange={(value) =>
                  setLimits((prev) => ({
                    ...prev,
                    dailyLimitStroops: value.toString(),
                  }))
                }
                style={{ width: "100%" }}
              />
            </div>
            {!limitsValid && (
              <p className="onboarding-limit-error" role="alert">
                {t("steps.limits.validationError")}
              </p>
            )}
          </div>
        )}
        {currentStep === 3 && (
          <div className="onboarding-complete">
            <p>{t("steps.complete.body")}</p>
          </div>
        )}
      </OnboardingStep>
    </div>
  );
}
