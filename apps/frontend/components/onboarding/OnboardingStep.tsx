"use client";

import { useTranslations } from "next-intl";
import { Card, Button } from "@delegolabs/ui";

export interface OnboardingStepProps {
  stepIndex: number;
  totalSteps: number;
  title: string;
  description: string;
  children: React.ReactNode;
  onNext: () => void;
  onBack?: () => void;
  onSkip?: () => void;
  isLast?: boolean;
  nextDisabled?: boolean;
}

export function OnboardingStep({
  stepIndex,
  totalSteps,
  title,
  description,
  children,
  onNext,
  onBack,
  onSkip,
  isLast = false,
  nextDisabled = false,
}: OnboardingStepProps) {
  const t = useTranslations("onboarding");

  return (
    <div className="onboarding-step">
      <div className="onboarding-step-header">
        <span className="onboarding-step-counter">
          {t("stepCounter", { current: stepIndex + 1, total: totalSteps })}
        </span>
        <h1 className="onboarding-step-title">{title}</h1>
        <p className="onboarding-step-description">{description}</p>
      </div>

      <Card
        title={title}
        titleLevel={2}
        ariaLabel={t("stepCardAriaLabel", { title })}
      >
        <div className="onboarding-step-content">{children}</div>
      </Card>

      <div className="onboarding-step-actions">
        {onBack && (
          <Button variant="secondary" onClick={onBack}>
            {t("actions.back")}
          </Button>
        )}
        {!isLast && onSkip && (
          <Button variant="ghost" onClick={onSkip}>
            {t("actions.skip")}
          </Button>
        )}
        <Button variant="primary" onClick={onNext} disabled={nextDisabled}>
          {isLast ? t("actions.getStarted") : t("actions.next")}
        </Button>
      </div>
    </div>
  );
}
