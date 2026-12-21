import { appendFileSync, existsSync, readFileSync } from "node:fs";

/** One JSON object per line. Each result is saved as soon as it arrives, so a stopped run loses nothing. */
export class JsonLines<Row> {
  constructor(private readonly path: string) {}

  read(): Row[] {
    if (!existsSync(this.path)) return [];
    return readFileSync(this.path, "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line) as Row);
  }

  append(row: Row): void {
    appendFileSync(this.path, `${JSON.stringify(row)}\n`);
  }
}
