import type { FixKind } from "@paytriage/core";

export interface RuleNote {
  /** What the rule means and why it matters. Sent to the model, and used when no model is available. */
  readonly meaning: string;
  readonly fix: { readonly kind: FixKind; readonly text: string };
}

const note = (meaning: string, kind: FixKind, text: string): RuleNote => ({ meaning, fix: { kind, text } });

/** One fixed note per rule. A test checks that none is missing. */
export const RULE_NOTES: Readonly<Record<string, RuleNote>> = {
  "PARSE-001": note(
    "The file is not complete, well-formed XML, so no payment details can be read from it. This often means the file was cut off or edited by hand.",
    "confirm_with_sender",
    "Compare the file with the sender's original and ask them to send it again if it is damaged.",
  ),
  "PARSE-002": note(
    "The file contains a DOCTYPE. These can make a system read other files or use up its memory, and payment messages do not need them.",
    "remove_element",
    "Remove the DOCTYPE, then find out which system added it.",
  ),
  "PARSE-003": note(
    "The file is larger than this tool accepts. The limit protects the service and says nothing about whether the payment is valid.",
    "restructure",
    "Split the batch into smaller messages, or test one transaction at a time.",
  ),
  "PARSE-004": note(
    "The file is nested more deeply, or has more elements, than this tool accepts. The limit protects the service.",
    "restructure",
    "Check for elements nested by mistake, or split the batch into smaller messages.",
  ),
  "STR-001": note(
    "The message does not declare the version this tool checks, so the results may not apply to it.",
    "confirm_with_sender",
    "Confirm which message version the sender meant to use, and check the namespace on the first element.",
  ),
  "STR-002": note(
    "The main element of a customer credit transfer is missing. This may be a different type of payment message.",
    "confirm_with_sender",
    "Confirm the message type with the sender.",
  ),
  "STR-003": note(
    "The message contains an element that this version does not allow in that place. A receiving system that checks the schema will reject it.",
    "restructure",
    "Check the element's spelling and position. Remove it if it does not belong there.",
  ),
  "STR-004": note(
    "The elements are present but in the wrong order. The schema fixes the order, so a receiving system can reject the message even though nothing is missing.",
    "restructure",
    "Move the element to the position the schema gives it.",
  ),
  "MAND-001": note(
    "A required group header field is missing. The receiving bank needs it to identify the message and process it.",
    "add_element",
    "Add the missing element, using the value from the system that created the message.",
  ),
  "MAND-002": note(
    "A required transaction field is missing. Without it the payment cannot be traced, settled or charged correctly.",
    "add_element",
    "Add the missing element, using the value from the original payment instruction.",
  ),
  "MAND-003": note(
    "One of the parties or banks that every payment must name is missing, so the payment cannot be routed or screened.",
    "confirm_with_sender",
    "Get the missing party or bank details from the sender. Do not fill them in from another payment.",
  ),
  "ACCT-001": note(
    "The account number does not have the shape of an IBAN. Spaces, dashes or a missing country code are common causes.",
    "confirm_with_sender",
    "Ask the sender to confirm the IBAN, written without spaces.",
  ),
  "ACCT-002": note(
    "Each country uses one fixed IBAN length, and this IBAN does not match it. Characters were probably lost or added.",
    "confirm_with_sender",
    "Ask the sender to confirm the full IBAN.",
  ),
  "ACCT-003": note(
    "The IBAN has the right length but fails its built-in checksum, so at least one character is wrong. The checksum cannot show which one.",
    "confirm_with_sender",
    "Ask the sender to confirm the IBAN. Do not guess a correction, because a different number could belong to someone else.",
  ),
  "BIC-001": note(
    "The bank identifier does not have the required shape, so the bank cannot be identified from it.",
    "confirm_with_sender",
    "Confirm the bank's identifier with the sender or in a bank directory.",
  ),
  "AMT-001": note(
    "The amount cannot be read as a number. Thousands separators and extra decimal points are common causes.",
    "correct_value",
    "Write the amount as plain digits with one decimal point and no separators.",
  ),
  "AMT-002": note(
    "The amount is zero or negative. A payment is expected to move a positive amount, and the direction is never shown with a minus sign.",
    "confirm_with_sender",
    "Confirm the intended amount with the sender.",
  ),
  "AMT-003": note(
    "Each currency has a fixed number of decimal places, and this amount is written with more than its currency allows.",
    "confirm_with_sender",
    "Confirm the exact amount, then write it with the allowed number of decimal places. Do not round it yourself.",
  ),
  "AMT-004": note(
    "The currency is missing, badly formed or not in the list of current currency codes, so the amount is ambiguous.",
    "confirm_with_sender",
    "Confirm the currency with the sender and check the code against the current ISO list.",
  ),
  "AMT-005": note(
    "The group total and the transactions disagree. A transaction may be missing, repeated or changed.",
    "confirm_with_sender",
    "Compare the batch with the sender's records before changing the total or any transaction.",
  ),
  "AMT-006": note(
    "When a message has a group total, all its transactions must use the total's currency. Otherwise the total has no meaning.",
    "restructure",
    "Put transactions in other currencies in a separate message, after checking that the currency is right.",
  ),
  "AMT-007": note(
    "The customer's currency and the settlement currency differ, but the exchange rate that links them is missing.",
    "add_element",
    "Add the exchange rate that was applied to this payment, taken from the sending bank's records.",
  ),
  "AMT-008": note(
    "Both amounts use the same currency, so there is nothing to convert and an exchange rate is not allowed.",
    "remove_element",
    "Remove the exchange rate, after checking that both currencies are right.",
  ),
  "CNT-001": note(
    "The declared number of transactions does not match the message. Transactions may have been lost or added.",
    "confirm_with_sender",
    "Check with the sender how many transactions the message should hold before changing the count.",
  ),
  "DATE-001": note(
    "The creation date and time is not a real date in the required format, so the message cannot be placed in time.",
    "correct_value",
    "Write the date and time in the required format, using the time the message was created.",
  ),
  "DATE-002": note(
    "The settlement date is not a real calendar date in the required format, so the payment cannot be scheduled.",
    "confirm_with_sender",
    "Confirm the intended settlement date and write it in the required format.",
  ),
  "DATE-003": note(
    "No settlement date applies to this transaction. It must be given once, either for the whole group or for each transaction.",
    "add_element",
    "Add the agreed settlement date to the group header, or to each transaction if the dates differ.",
  ),
  "DATE-004": note(
    "The settlement date is given both for the group and for a transaction. Only one level may be used, because the two could disagree.",
    "remove_element",
    "Keep the date at one level only. If the two dates differ, find out which one is right first.",
  ),
  "DATE-005": note(
    "The settlement date is earlier than the day the message was created. This may be an old message sent again, or a typing mistake.",
    "confirm_with_sender",
    "Confirm the settlement date and check that the payment has not already been processed.",
  ),
  "DATE-006": note(
    "The settlement date is much later than the day the message was created. That can be deliberate, but often it is a wrong month or year.",
    "confirm_with_sender",
    "Confirm that the payment is meant to settle on that date.",
  ),
  "CHG-001": note(
    "The charge bearer says who pays the bank charges, and this value is not one of the allowed codes. Codes from the older SWIFT MT format are a common cause.",
    "correct_value",
    "Replace the value with the allowed code that matches the sender's instruction.",
  ),
  "CHG-002": note(
    "The creditor pays the charges, so the message must show what was charged.",
    "add_element",
    "Add the charges information. If nothing was charged, state a zero amount.",
  ),
  "CHG-003": note(
    "The message lists charges but not the amount originally instructed, so the effect of the charges cannot be checked.",
    "add_element",
    "Add the instructed amount from the original payment instruction.",
  ),
  "STTL-001": note(
    "The settlement method says how the banks settle with each other, and this value is not one of the allowed codes.",
    "confirm_with_sender",
    "Confirm how the payment settles, then use the allowed code for it.",
  ),
  "ID-001": note(
    "The message identifier is empty or longer than allowed, so other systems may reject it or cut it short.",
    "correct_value",
    "Give the message an identifier within the allowed length that is not already in use.",
  ),
  "ID-002": note(
    "The UETR tracks a payment across banks, and this one does not have the required format.",
    "confirm_with_sender",
    "Get the original UETR from the sender. Do not create a new one for a payment that is already being tracked.",
  ),
  "ID-003": note(
    "Two transactions share one UETR, so they cannot be tracked separately. One may be a duplicate.",
    "confirm_with_sender",
    "Check whether this is the same payment twice. If not, each payment needs its own UETR.",
  ),
  "DUP-001": note(
    "A message with this identifier has been seen before. Processing it again could pay twice.",
    "confirm_with_sender",
    "Hold the message and check whether the earlier one was processed.",
  ),
};
