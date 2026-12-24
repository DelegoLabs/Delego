import { useMemo } from "react";
import type { AddressValidationResult } from "../types/addressValidation";
import {
  formatPostalCode,
  getCountryLabel,
  isValidPostalCode,
  normalizeCountryCode,
} from "../lib/postalCodeValidation";

export interface UseAddressValidationParams {
  streetAddress: string;
  postalCode: string;
  countryCode: string;
}

const PO_BOX_PATTERN = /(^|\s)(p\.?\s*o\.?\s*box|post\s*office\s*box|po\s*box)(\s|$)/i;

/**
 * Validates the address inputs and returns the normalized address result.
 * The actual validation logic can be implemented in a later step.
 */
export function useAddressValidation({
  streetAddress,
  postalCode,
  countryCode,
}: UseAddressValidationParams): AddressValidationResult {
  return useMemo<AddressValidationResult>(() => {
    const normalizedCountryCode = normalizeCountryCode(countryCode);
    const formattedPostalCode = formatPostalCode(postalCode, normalizedCountryCode);
    const normalizedStreetAddress = streetAddress.trim();

    if (!normalizedStreetAddress || !formattedPostalCode || !normalizedCountryCode) {
      return {
        isValid: false,
        formattedPostalCode,
        countryCode: normalizedCountryCode,
        validationError: "Street address, postal code, and country code are required.",
      };
    }

    if (PO_BOX_PATTERN.test(normalizedStreetAddress)) {
      return {
        isValid: false,
        formattedPostalCode,
        countryCode: normalizedCountryCode,
        validationError: "P.O. Box addresses are not accepted for this delivery.",
      };
    }

    if (!isValidPostalCode(formattedPostalCode, normalizedCountryCode)) {
      return {
        isValid: false,
        formattedPostalCode,
        countryCode: normalizedCountryCode,
        validationError: `Invalid postal code for ${getCountryLabel(normalizedCountryCode)}.`,
      };
    }

    return {
      isValid: true,
      formattedPostalCode,
      countryCode: normalizedCountryCode,
    };
  }, [streetAddress, postalCode, countryCode]);
}
