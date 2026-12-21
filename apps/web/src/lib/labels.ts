import type { FixKind, RuleInfo } from "@paytriage/core";

export const FIX_LABELS: Record<FixKind, string> = {
  correct_value: "Correct the value",
  add_element: "Add the missing element",
  remove_element: "Remove the element",
  restructure: "Change the structure",
  confirm_with_sender: "Confirm with the sender",
};

export const BASIS_LABELS: Record<RuleInfo["basis"], string> = {
  schema: "ISO 20022 message structure",
  guide: "Published bank or scheme guide",
  reference: "Reference data",
  policy: "PayTriage policy",
};
