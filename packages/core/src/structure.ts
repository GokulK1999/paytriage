/**
 * The parts of pacs.008.001.08 we model, in schema order.
 *
 * Source: type definitions generated from the .08 schema in moov-io/iso20022 v0.2.1
 * (pkg/pacs_v08), compared with that library's copy of the .09 schema.
 * Anything not listed here is not checked by STR-003 and STR-004.
 */
export const NAMESPACE = "urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08";
export const MESSAGE = "FIToFICstmrCdtTrf";

const AGENT = ["FinInstnId", "BrnchId"];
const PARTY = ["Nm", "PstlAdr", "Id", "CtryOfRes", "CtctDtls"];
const ACCOUNT = ["Id", "Tp", "Ccy", "Nm", "Prxy"];

const HEADER_AGENTS = ["InstgAgt", "InstdAgt"];
const TX_AGENTS = [
  "PrvsInstgAgt1", "PrvsInstgAgt2", "PrvsInstgAgt3", "InstgAgt", "InstdAgt",
  "IntrmyAgt1", "IntrmyAgt2", "IntrmyAgt3", "DbtrAgt", "CdtrAgt",
];
const TX_PARTIES = ["UltmtDbtr", "InitgPty", "Dbtr", "Cdtr", "UltmtCdtr"];
const TX_ACCOUNTS = ["DbtrAcct", "CdtrAcct"];

const transactionOrder = [
  "PmtId", "PmtTpInf", "IntrBkSttlmAmt", "IntrBkSttlmDt", "SttlmPrty", "SttlmTmIndctn",
  "SttlmTmReq", "AccptncDtTm", "PoolgAdjstmntDt", "InstdAmt", "XchgRate", "ChrgBr", "ChrgsInf",
  "PrvsInstgAgt1", "PrvsInstgAgt1Acct", "PrvsInstgAgt2", "PrvsInstgAgt2Acct",
  "PrvsInstgAgt3", "PrvsInstgAgt3Acct", "InstgAgt", "InstdAgt",
  "IntrmyAgt1", "IntrmyAgt1Acct", "IntrmyAgt2", "IntrmyAgt2Acct", "IntrmyAgt3", "IntrmyAgt3Acct",
  "UltmtDbtr", "InitgPty", "Dbtr", "DbtrAcct", "DbtrAgt", "DbtrAgtAcct",
  "CdtrAgt", "CdtrAgtAcct", "Cdtr", "CdtrAcct", "UltmtCdtr",
  "InstrForCdtrAgt", "InstrForNxtAgt", "Purp", "RgltryRptg", "Tax", "RltdRmtInf", "RmtInf",
  "SplmtryData",
];

/** Keyed by the element's path below the message, without indexes. */
export const STRUCTURE: ReadonlyMap<string, readonly string[]> = new Map([
  ["", ["GrpHdr", "CdtTrfTxInf", "SplmtryData"]],
  ["GrpHdr", [
    "MsgId", "CreDtTm", "BtchBookg", "NbOfTxs", "CtrlSum", "TtlIntrBkSttlmAmt", "IntrBkSttlmDt",
    "SttlmInf", "PmtTpInf", "InstgAgt", "InstdAgt",
  ]],
  ["GrpHdr/SttlmInf", [
    "SttlmMtd", "SttlmAcct", "ClrSys", "InstgRmbrsmntAgt", "InstgRmbrsmntAgtAcct",
    "InstdRmbrsmntAgt", "InstdRmbrsmntAgtAcct", "ThrdRmbrsmntAgt", "ThrdRmbrsmntAgtAcct",
  ]],
  ["CdtTrfTxInf", transactionOrder],
  ["CdtTrfTxInf/PmtId", ["InstrId", "EndToEndId", "TxId", "UETR", "ClrSysRef"]],
  ["CdtTrfTxInf/ChrgsInf", ["Amt", "Agt"]],
  ...HEADER_AGENTS.map((name): [string, string[]] => [`GrpHdr/${name}`, AGENT]),
  ...TX_AGENTS.map((name): [string, string[]] => [`CdtTrfTxInf/${name}`, AGENT]),
  ...TX_PARTIES.map((name): [string, string[]] => [`CdtTrfTxInf/${name}`, PARTY]),
  ...TX_ACCOUNTS.map((name): [string, string[]] => [`CdtTrfTxInf/${name}`, ACCOUNT]),
]);

/**
 * Element names we recognise. Any other name in a message was chosen by whoever wrote it,
 * so it is treated as untrusted text and never sent to a model.
 */
export const KNOWN_ELEMENTS: ReadonlySet<string> = new Set([
  "Document", MESSAGE, "IBAN", "Othr", "BICFI", "AnyBIC", "OrgId", "PrvtId", "Ustrd", "Strd",
  ...[...STRUCTURE.values()].flat(),
]);
