# Validation rules

Target message: `pacs.008.001.08`.

**Basis** says where a rule comes from and how sure we are:

- **Seen**: found in a published bank or scheme guide listed at the end. Still to be checked against the official ISO 20022 message definition report.
- **Verify**: from general knowledge. Must be checked against the official source before it is implemented.
- **Policy**: a PayTriage choice, not a claim about the standard.

Severity is a PayTriage choice throughout. The standard does not define it.

| ID | Checks | Severity | Basis |
|---|---|---|---|
| PARSE-001 | XML is not well formed | error | Policy |
| PARSE-002 | Message contains a DOCTYPE | error | Policy |
| PARSE-003 | Message exceeds the size limit | error | Policy |
| PARSE-004 | Message exceeds the depth or element limit | error | Policy |
| STR-001 | Namespace is not the supported pacs.008 version | error | Policy |
| STR-002 | `FIToFICstmrCdtTrf` is missing | error | Verify |
| STR-003 | Unknown element inside a part we model | error | Verify |
| STR-004 | Elements are out of order | error | Verify |
| MAND-001 | Missing group header field: `MsgId`, `CreDtTm`, `NbOfTxs`, `SttlmInf/SttlmMtd` | error | Seen |
| MAND-002 | Missing transaction field: `PmtId/EndToEndId`, `IntrBkSttlmAmt`, `ChrgBr`, or no `CdtTrfTxInf` at all | error | Seen |
| MAND-003 | Missing party or agent: `Dbtr`, `DbtrAgt`, `CdtrAgt`, `Cdtr` | error | Seen |
| ACCT-001 | IBAN has invalid characters or shape | error | Verify |
| ACCT-002 | IBAN length is wrong for its country | error | Verify |
| ACCT-003 | IBAN fails the mod-97 checksum | error | Verify |
| BIC-001 | `BICFI` is not a valid 8 or 11 character BIC | error | Verify |
| AMT-001 | Amount is not a plain decimal, or has too many digits | error | Verify |
| AMT-002 | Amount is zero or negative | error | Policy |
| AMT-003 | More decimal places than the currency allows | error | Verify |
| AMT-004 | Currency code is not in the ISO 4217 list | error | Verify |
| AMT-005 | `TtlIntrBkSttlmAmt` does not equal the sum of the transactions | error | Seen |
| AMT-006 | Group total present but transaction currencies differ | error | Seen |
| AMT-007 | Instructed and settlement currencies differ, but `XchgRate` is missing | error | Seen |
| AMT-008 | Currencies are the same, but `XchgRate` is present | error | Seen |
| CNT-001 | `NbOfTxs` does not equal the number of transactions | error | Seen |
| DATE-001 | `CreDtTm` is not a valid date and time | error | Verify |
| DATE-002 | `IntrBkSttlmDt` is not a real calendar date | error | Verify |
| DATE-003 | Settlement date missing at both group and transaction level | error | Seen |
| DATE-004 | Settlement date present at both levels | error | Seen |
| DATE-005 | Settlement date is before the creation date | warning | Policy |
| DATE-006 | Settlement date is unusually far after the creation date | warning | Policy |
| CHG-001 | `ChrgBr` is not `DEBT`, `CRED`, `SHAR` or `SLEV` | error | Seen |
| CHG-002 | `ChrgBr` is `CRED` but `ChrgsInf` is missing | error | Seen |
| CHG-003 | `ChrgsInf` is present but `InstdAmt` is missing | error | Seen |
| STTL-001 | `SttlmMtd` is not `INDA`, `INGA`, `COVE` or `CLRG` | error | Seen |
| ID-001 | `MsgId` is empty or longer than 35 characters | error | Verify |
| ID-002 | `UETR` is not a lowercase version 4 UUID | error | Seen |
| ID-003 | The same `UETR` appears twice in one message | error | Policy |
| DUP-001 | `MsgId` is in the history supplied by the caller | error | Policy |

## Points that need care

- **CHG-002 may belong to a scheme.** The Payments Canada guide lists it among its rules, and also has its own local version. Check whether it is in the base standard. If not, relabel it.
- **A zero amount may be valid under the base schema.** An older message in the same family allows zero, which is why AMT-002 is labelled Policy.
- **Schemes narrow the standard.** The US RTP schema for this same message allows only `SLEV`, `CLRG` and `USD`. A message can pass these rules and still be rejected by a scheme.
- **CBPR+ rules are out of scope.** The app must say so.
- **This is not full schema validation.** Only the parts listed here are modelled. Elements elsewhere are left alone and reported as "not checked".
- **Country and currency data** will be generated from the Swift IBAN Registry and the ISO 4217 list, with source and date recorded. They will not be typed from memory.

## Sources read on 21 December 2026

- [Payments Canada, Lynx pacs.008 guide](https://www.payments.ca/sites/default/files/lynx_fi_to_fi_customer_credit_transfer_pacs.008.pdf): cross-field rules (R6 to R9, R11, R32 to R35). Read through an automated page reader, not page by page.
- [BNZ, pacs.008 guide](https://bnz.co.nz/assets/bnz/business-banking/help-and-support/SWIFT-MX_pacs_008.pdf): mandatory fields and code lists. This guide covers version `.10`, not `.08`.
- [moov-io/rtp20022](https://github.com/moov-io/rtp20022): the RTP version of the `.08` schema, including the UETR pattern.

## To verify before Stage 2

Download the pacs.008.001.08 schema and message definition report from [iso20022.org](https://www.iso20022.org/catalogue-messages/iso-20022-messages-archive), then check every row marked Seen or Verify.
