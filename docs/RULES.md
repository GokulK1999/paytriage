# Validation rules

Target message: `pacs.008.001.08`.

**Basis** says where a rule comes from:

- **Schema**: element names, order, patterns and code lists. Taken from the open source library [moov-io/iso20022](https://github.com/moov-io/iso20022) v0.2.1, which has Go types for version `.08` and a copy of the schema for version `.09`. We have not yet compared them with a download from iso20022.org.
- **Guide**: a cross-field rule in the Payments Canada guide, listed there under "ISO 20022 Rules" or as a validation rule. Still to be checked against the official message definition report.
- **Reference**: depends on a published list or algorithm (IBAN registry, mod-97, ISO 4217).
- **Policy**: a PayTriage choice, not a claim about the standard.

Severity is a PayTriage choice throughout. The standard does not define it.

| ID | Checks | Severity | Basis |
|---|---|---|---|
| PARSE-001 | XML is not well formed | error | Policy |
| PARSE-002 | Message contains a DOCTYPE | error | Policy |
| PARSE-003 | Message exceeds the size limit | error | Policy |
| PARSE-004 | Message exceeds the depth or element limit | error | Policy |
| STR-001 | Namespace is not the supported pacs.008 version | error | Policy |
| STR-002 | `FIToFICstmrCdtTrf` is missing | error | Schema |
| STR-003 | Unknown element inside a part we model | error | Schema |
| STR-004 | Elements are out of order | error | Schema |
| MAND-001 | Missing group header field: `MsgId`, `CreDtTm`, `NbOfTxs`, `SttlmInf/SttlmMtd` | error | Schema |
| MAND-002 | Missing transaction field: `PmtId/EndToEndId`, `IntrBkSttlmAmt`, `ChrgBr`, or no `CdtTrfTxInf` at all | error | Schema |
| MAND-003 | Missing party or agent: `Dbtr`, `DbtrAgt`, `CdtrAgt`, `Cdtr` | error | Schema |
| ACCT-001 | IBAN has invalid characters or shape | error | Schema |
| ACCT-002 | IBAN length is wrong for its country | error | Reference |
| ACCT-003 | IBAN fails the mod-97 checksum | error | Reference |
| BIC-001 | `BICFI` is not a valid 8 or 11 character BIC | error | Schema |
| AMT-001 | Amount is not a plain decimal, or has too many digits | error | Schema |
| AMT-002 | Payment amount is zero or negative, or a charge is negative | error | Policy |
| AMT-003 | More decimal places than the currency allows | error | Reference |
| AMT-004 | Currency is missing or badly formed. A well-formed code missing from the ISO 4217 list is only a warning | error | Reference |
| AMT-005 | `TtlIntrBkSttlmAmt` does not equal the sum of the transactions | error | Guide |
| AMT-006 | Group total present but transaction currencies differ | error | Guide |
| AMT-007 | Instructed and settlement currencies differ, but `XchgRate` is missing | error | Guide |
| AMT-008 | Currencies are the same, but `XchgRate` is present | error | Guide |
| CNT-001 | `NbOfTxs` does not equal the number of transactions | error | Guide |
| DATE-001 | `CreDtTm` is not a valid date and time | error | Schema |
| DATE-002 | `IntrBkSttlmDt` is not a real calendar date | error | Schema |
| DATE-003 | Settlement date missing at both group and transaction level | error | Guide |
| DATE-004 | Settlement date present at both levels | error | Guide |
| DATE-005 | Settlement date is before the creation date | warning | Policy |
| DATE-006 | Settlement date is unusually far after the creation date | warning | Policy |
| CHG-001 | `ChrgBr` is not `DEBT`, `CRED`, `SHAR` or `SLEV` | error | Schema |
| CHG-002 | `ChrgBr` is `CRED` but `ChrgsInf` is missing | error | Guide |
| CHG-003 | `ChrgsInf` is present but `InstdAmt` is missing | error | Guide |
| STTL-001 | `SttlmMtd` is not `INDA`, `INGA`, `COVE` or `CLRG` | error | Schema |
| ID-001 | `MsgId` is empty or longer than 35 characters | error | Schema |
| ID-002 | `UETR` is not a lowercase version 4 UUID | error | Schema |
| ID-003 | The same `UETR` appears twice in one message | error | Policy |
| DUP-001 | `MsgId` is in the history supplied by the caller | error | Policy |

## Points that need care

- **CHG-002 may belong to a scheme.** The Payments Canada guide lists it among its rules, and also has its own local version. Check whether it is in the base standard. If not, relabel it.
- **A zero amount is valid under the schema**, which sets the minimum to 0. Only a negative amount breaks it. AMT-002 is labelled Policy because it also rejects zero.
- **AMT-003 counts decimal places as written**, so `100.00` in yen is reported even though the value is whole.
- **Schemes narrow the standard.** The US RTP schema for this same message allows only `SLEV`, `CLRG` and `USD`. A message can pass these rules and still be rejected by a scheme.
- **CBPR+ rules are out of scope.** The "How it works" page says so.
- **This is not full schema validation.** Only the parts listed here are modelled. Elements elsewhere are left alone, and the app does not list them.
- **Country and currency data is generated**, not typed, by `npm run reference-data`. IBAN lengths come from the `ibantools` package. The currency list is dated 25 June 2024, so newer currencies give a warning.

## Known gaps

- An element that appears twice when the schema allows it once is not reported.
- `EndToEndId` length is not checked.
- A BIC's country code is not checked against a country list.
- Messages wrapped in an envelope or preceded by a business header are not unwrapped.

## Sources read on 21 December 2026

- [Payments Canada, Lynx pacs.008 guide](https://www.payments.ca/sites/default/files/lynx_fi_to_fi_customer_credit_transfer_pacs.008.pdf): cross-field rules (R6 to R9, R11, R32 to R35). Read through an automated page reader, not page by page.
- [BNZ, pacs.008 guide](https://bnz.co.nz/assets/bnz/business-banking/help-and-support/SWIFT-MX_pacs_008.pdf): mandatory fields and code lists. This guide covers version `.10`, not `.08`.
- [moov-io/rtp20022](https://github.com/moov-io/rtp20022): the RTP version of the `.08` schema, including the UETR pattern.

## Still to verify

Download the pacs.008.001.08 schema and message definition report from [iso20022.org](https://www.iso20022.org/catalogue-messages/iso-20022-messages-archive). Compare the schema with `packages/core/src/structure.ts` and every Schema row, and the report with every Guide row.
