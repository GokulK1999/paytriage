import { describe, expect, it } from "vitest";
import { validate } from "@paytriage/core";
import { buildMessage, makeIban } from "@paytriage/fixtures";
import { HEADER, TX, edit, message, only, payment, ruleIds } from "./helpers";

const valid = buildMessage();
const without = (element: string): string =>
  edit(valid, new RegExp(`\\s*<${element}[ >][\\s\\S]*?</${element}>`), "");

describe("structure rules", () => {
  it("STR-001: another version of the message", () => {
    expect(ruleIds(edit(valid, "pacs.008.001.08", "pacs.008.001.10"))).toEqual(["STR-001"]);
  });
  it("STR-001: a message inside another element", () => {
    const wrapped = edit(edit(valid, "<Document ", "<Envelope "), "</Document>", "</Envelope>");
    expect(ruleIds(wrapped)).toEqual(["STR-001"]);
  });
  it("STR-002: another message type stops the message rules", () => {
    const xml = valid.replaceAll("FIToFICstmrCdtTrf", "FICdtTrf");
    expect(ruleIds(xml)).toEqual(["STR-002"]);
  });
  it("STR-003: an unknown element", () => {
    const finding = only(validate(edit(valid, "<ChrgBr>", "<Priority>1</Priority><ChrgBr>")));
    expect(finding).toMatchObject({ ruleId: "STR-003", path: `${TX}/Priority` });
    expect(finding.facts["element"]).toBe("unrecognised name");
  });
  it("STR-003: a known name in a foreign namespace", () => {
    expect(ruleIds(edit(valid, "<Nm>", '<Nm xmlns="urn:other">'))).toEqual(["STR-003"]);
  });
  it("STR-003: leaves parts it does not model alone", () => {
    const xml = edit(valid, "    </CdtTrfTxInf>", "<RmtInf><Anything/></RmtInf></CdtTrfTxInf>");
    expect(ruleIds(xml)).toEqual([]);
  });
  it("STR-004: elements in the wrong order", () => {
    const xml = edit(valid, /(<MsgId>.*<\/MsgId>)(\s*)(<CreDtTm>.*<\/CreDtTm>)/, "$3$2$1");
    const finding = only(validate(xml));
    expect(finding).toMatchObject({ ruleId: "STR-004", path: `${HEADER}/MsgId` });
    expect(finding.facts).toMatchObject({ element: "MsgId", mustComeBefore: "CreDtTm" });
  });
});

describe("mandatory field rules", () => {
  it.each([
    ["MsgId", "MAND-001", `${HEADER}/MsgId`],
    ["CreDtTm", "MAND-001", `${HEADER}/CreDtTm`],
    ["NbOfTxs", "MAND-001", `${HEADER}/NbOfTxs`],
    ["SttlmMtd", "MAND-001", `${HEADER}/SttlmInf/SttlmMtd`],
    ["SttlmInf", "MAND-001", `${HEADER}/SttlmInf`],
    ["EndToEndId", "MAND-002", `${TX}/PmtId/EndToEndId`],
    ["PmtId", "MAND-002", `${TX}/PmtId`],
    ["IntrBkSttlmAmt", "MAND-002", `${TX}/IntrBkSttlmAmt`],
    ["ChrgBr", "MAND-002", `${TX}/ChrgBr`],
    ["Dbtr", "MAND-003", `${TX}/Dbtr`],
    ["DbtrAgt", "MAND-003", `${TX}/DbtrAgt`],
    ["CdtrAgt", "MAND-003", `${TX}/CdtrAgt`],
    ["Cdtr", "MAND-003", `${TX}/Cdtr`],
  ])("missing %s gives one %s", (element, ruleId, path) => {
    expect(only(validate(without(element)))).toMatchObject({ ruleId, path });
  });
  it("MAND-002: no transactions at all", () => {
    expect(only(validate(without("CdtTrfTxInf")))).toMatchObject({ ruleId: "MAND-002", path: TX });
  });
  it("MAND-001: no group header", () => {
    // The settlement date was in the header, so DATE-003 is right to report it too.
    expect(ruleIds(without("GrpHdr"))).toEqual(["MAND-001", "DATE-003"]);
  });
});

describe("account and bank rules", () => {
  const iban = makeIban("DE", "000000000000000001");
  it.each([
    ["ACCT-001", "spaces", "DE89 0000 0000 0000 0000 01"],
    ["ACCT-001", "a lowercase country", iban.toLowerCase()],
    ["ACCT-001", "nothing in it", ""],
    ["ACCT-002", "a missing digit", iban.slice(0, -1)],
    ["ACCT-002", "an extra digit", `${iban}0`],
    ["ACCT-002", "a country without IBANs", "ZZ00123456"],
    ["ACCT-003", "a changed digit", `${iban.slice(0, -1)}2`],
  ])("%s: IBAN with %s", (ruleId, _name, debtorIban) => {
    expect(payment({ debtorIban })).toEqual([ruleId]);
  });
  it.each(["DE", "GB", "NO", "MT"])("accepts a correct %s IBAN", (country) => {
    const bban = { DE: "0".repeat(18), GB: `TEST${"0".repeat(14)}`, NO: "0".repeat(11), MT: `TEST${"0".repeat(23)}` };
    expect(payment({ debtorIban: makeIban(country, bban[country as keyof typeof bban]) })).toEqual([]);
  });
  it("never offers a corrected account number", () => {
    const finding = only(validate(buildMessage({ transactions: [{ debtorIban: `${iban.slice(0, -1)}2` }] })));
    expect(finding.allowedFixes).toEqual(["confirm_with_sender"]);
  });

  it.each(["ZZZBGBZ", "ZZZBGBZZX", "zzzbgbzz", "ZZZB1BZZ", "ZZZBGBZZ ", ""])("BIC-001: %j", (creditorBic) => {
    expect(payment({ creditorBic })).toEqual(["BIC-001"]);
  });
  it.each(["ZZZBGBZZ", "ZZZBGBZZXXX", "Z1Z2GB22"])("accepts BIC %s", (creditorBic) => {
    expect(payment({ creditorBic })).toEqual([]);
  });
});

describe("amount rules", () => {
  it.each(["1,250.00", "12.5.0", "abc", "", ".", "1e3", "1.123456", "1234567890123456789"])(
    "AMT-001: %j",
    (amount) => {
      expect(payment({ amount })).toEqual(["AMT-001"]);
    },
  );
  it.each(["0", "0.00", "-5.00"])("AMT-002: %s", (amount) => {
    expect(payment({ amount })).toEqual(["AMT-002"]);
  });
  it("AMT-002: allows a zero charge but not a negative one", () => {
    const withCharge = (charge: string) =>
      payment({
        beforeChargeBearer: '<InstdAmt Ccy="EUR">1250.00</InstdAmt>',
        afterChargeBearer: `<ChrgsInf><Amt Ccy="EUR">${charge}</Amt><Agt/></ChrgsInf>`,
      });
    expect(withCharge("0.00")).toEqual([]);
    expect(withCharge("-1.00")).toEqual(["AMT-002"]);
  });
  it.each([
    ["JPY", "100.5"],
    ["JPY", "100.00"],
    ["EUR", "100.123"],
    ["BHD", "1.2345"],
  ])("AMT-003: %s %s", (currency, amount) => {
    expect(payment({ currency, amount })).toEqual(["AMT-003"]);
  });
  it.each([
    ["JPY", "100"],
    ["EUR", "0.01"],
    ["BHD", "1.234"],
    ["XAU", "1.23456"], // Gold has no defined decimal places.
  ])("accepts %s %s", (currency, amount) => {
    expect(payment({ currency, amount })).toEqual([]);
  });
  it("AMT-004: a missing currency", () => {
    expect(ruleIds(edit(valid, ' Ccy="EUR"', ""))).toEqual(["AMT-004"]);
  });
  it("AMT-004: a badly formed code is an error, an unlisted one a warning", () => {
    const severity = (currency: string) =>
      only(validate(buildMessage({ transactions: [{ currency }] }))).severity;
    expect(severity("eur")).toBe("error");
    expect(severity("QQQ")).toBe("warning");
  });

  const EUR = (amount: string) => ({ total: { amount, currency: "EUR" } });
  it("AMT-005: the total is not the sum", () => {
    expect(message({ ...EUR("300.01"), transactions: [{ amount: "100" }, { amount: "200" }] })).toEqual(["AMT-005"]);
  });
  it("AMT-005: adds without floating point error", () => {
    expect(message({ ...EUR("0.30"), transactions: [{ amount: "0.10" }, { amount: "0.20" }] })).toEqual([]);
  });
  it("AMT-005: stays silent when an amount cannot be read", () => {
    expect(message({ ...EUR("5"), transactions: [{ amount: "x" }] })).toEqual(["AMT-001"]);
  });
  it("AMT-006: a transaction in another currency", () => {
    expect(message({ ...EUR("1250"), transactions: [{}, { currency: "USD" }] })).toEqual(["AMT-006"]);
  });
  it("AMT-006: mixed currencies are fine without a total", () => {
    expect(payment({}, { currency: "USD" })).toEqual([]);
  });

  const instructed = (currency: string) => `<InstdAmt Ccy="${currency}">1250.00</InstdAmt>`;
  const rate = "<XchgRate>1.1</XchgRate>";
  it("AMT-007: different currencies need a rate", () => {
    expect(payment({ beforeChargeBearer: instructed("USD") })).toEqual(["AMT-007"]);
    expect(payment({ beforeChargeBearer: instructed("USD") + rate })).toEqual([]);
  });
  it("AMT-008: the same currency must not have one", () => {
    expect(payment({ beforeChargeBearer: instructed("EUR") + rate })).toEqual(["AMT-008"]);
    expect(payment({ beforeChargeBearer: instructed("EUR") })).toEqual([]);
  });
  it.each(["2", "0", "one", "1.0", ""])("CNT-001: NbOfTxs of %j for one transaction", (count) => {
    expect(ruleIds(edit(valid, "<NbOfTxs>1<", `<NbOfTxs>${count}<`))).toEqual(["CNT-001"]);
  });
});

describe("date rules", () => {
  it.each(["2026-01-14", "2026-13-14T09:30:00", "2026-01-14T25:00:00", "14/01/2026 09:30", "2026-01-14T09:30:00+15:00"])(
    "DATE-001: %s",
    (createdAt) => {
      expect(message({ createdAt })).toEqual(["DATE-001"]);
    },
  );
  it.each(["2026-01-14T09:30:00", "2026-01-14T09:30:00.123+05:30", "2026-01-14T24:00:00"])("accepts %s", (createdAt) => {
    expect(message({ createdAt })).toEqual([]);
  });
  it.each(["2026-02-30", "2026-02-29", "2026-1-15", "15-01-2026", ""])("DATE-002: %j", (settlementDate) => {
    expect(message({ settlementDate })).toEqual(["DATE-002"]);
  });
  it("DATE-002: accepts 29 February in a leap year", () => {
    expect(message({ createdAt: "2028-02-28T09:00:00", settlementDate: "2028-02-29" })).toEqual([]);
  });
  const dated = { beforeChargeBearer: "<IntrBkSttlmDt>2026-01-15</IntrBkSttlmDt>" };
  it("DATE-003: reports each transaction without a date", () => {
    expect(message({ settlementDate: null, transactions: [dated, {}, {}] })).toEqual(["DATE-003", "DATE-003"]);
    expect(message({ settlementDate: null, transactions: [dated] })).toEqual([]);
  });
  it("DATE-004: a date at both levels", () => {
    expect(message({ transactions: [dated] })).toEqual(["DATE-004"]);
  });
  it("DATE-005: warns when settlement is before creation, not on the same day", () => {
    const finding = only(validate(buildMessage({ settlementDate: "2026-01-13" })));
    expect(finding).toMatchObject({ ruleId: "DATE-005", severity: "warning" });
    expect(message({ settlementDate: "2026-01-14" })).toEqual([]);
  });
  it("DATE-006: warns after 30 days, not on day 30", () => {
    expect(message({ settlementDate: "2026-02-13" })).toEqual([]);
    expect(message({ settlementDate: "2026-02-14" })).toEqual(["DATE-006"]);
  });
});

describe("charge, settlement and ID rules", () => {
  it.each(["SHA", "OUR", "shar", " SHAR", ""])("CHG-001: %j", (chargeBearer) => {
    expect(payment({ chargeBearer })).toEqual(["CHG-001"]);
  });
  it.each(["DEBT", "SHAR", "SLEV"])("accepts charge bearer %s", (chargeBearer) => {
    expect(payment({ chargeBearer })).toEqual([]);
  });
  const charges = { afterChargeBearer: '<ChrgsInf><Amt Ccy="EUR">1.00</Amt><Agt/></ChrgsInf>' };
  const instructed = { beforeChargeBearer: '<InstdAmt Ccy="EUR">1251.00</InstdAmt>' };
  it("CHG-002: CRED needs charges information", () => {
    expect(payment({ chargeBearer: "CRED" })).toEqual(["CHG-002"]);
    expect(payment({ chargeBearer: "CRED", ...charges, ...instructed })).toEqual([]);
  });
  it("CHG-003: charges information needs an instructed amount", () => {
    expect(payment(charges)).toEqual(["CHG-003"]);
  });
  it("STTL-001: an unknown settlement method", () => {
    expect(message({ settlementMethod: "GROS" })).toEqual(["STTL-001"]);
  });
  it.each(["INDA", "INGA", "COVE", "CLRG"])("accepts settlement method %s", (settlementMethod) => {
    expect(message({ settlementMethod })).toEqual([]);
  });
  it("ID-001: allows 1 to 35 characters", () => {
    expect(message({ messageId: "" })).toEqual(["ID-001"]);
    expect(message({ messageId: "X".repeat(35) })).toEqual([]);
    expect(message({ messageId: "X".repeat(36) })).toEqual(["ID-001"]);
  });
  it.each([
    ["capitals", "AAAAAAAA-0000-4000-8000-000000000001"],
    ["version 1", "00000000-0000-1000-8000-000000000001"],
    ["no dashes", "00000000000040008000000000000001"],
  ])("ID-002: UETR with %s", (_name, uetr) => {
    expect(payment({ uetr })).toEqual(["ID-002"]);
  });
  it("ID-003: reports the second use of a UETR", () => {
    const uetr = "00000000-0000-4000-8000-00000000000a";
    const finding = only(validate(buildMessage({ transactions: [{ uetr }, { uetr }] })));
    expect(finding).toMatchObject({ ruleId: "ID-003", path: `${TX}[2]/PmtId/UETR` });
  });
  it("DUP-001: uses only the history it is given", () => {
    const ids = (seenMessageIds: string[]) => validate(valid, { seenMessageIds }).map((f) => f.ruleId);
    expect(ids(["MSG-0001"])).toEqual(["DUP-001"]);
    expect(ids(["MSG-0002"])).toEqual([]);
  });
});
