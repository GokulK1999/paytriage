import type { Finding } from "@paytriage/core";
import { useState, type RefObject } from "react";
import type { SeverityFilter, Sort, SortKey } from "../lib/findings-list";
import { SeverityBadge } from "./SeverityBadge";

/** Thousands of rows would freeze the page. */
const PAGE = 100;

const COLUMNS: readonly { key: SortKey; label: string }[] = [
  { key: "severity", label: "Severity" },
  { key: "line", label: "Line" },
  { key: "rule", label: "Rule" },
  { key: "title", label: "Problem" },
];

export interface Filters {
  readonly severity: SeverityFilter;
  readonly text: string;
}

interface Props {
  readonly all: readonly Finding[];
  readonly shown: readonly Finding[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string) => void;
  readonly sort: Sort;
  readonly onSort: (sort: Sort) => void;
  readonly filters: Filters;
  readonly onFilters: (filters: Filters) => void;
  readonly searchBox: RefObject<HTMLInputElement | null>;
}

export function FindingsTable({ all, shown, selectedId, onSelect, sort, onSort, filters, onFilters, searchBox }: Props) {
  const amount = (severity: SeverityFilter) =>
    severity === "all" ? all.length : all.filter((finding) => finding.severity === severity).length;

  const [limit, setLimit] = useState(PAGE);
  // Never hide the selected row, for example after moving down with the keyboard.
  const selectedIndex = shown.findIndex(({ id }) => id === selectedId);
  const rows = shown.slice(0, Math.max(limit, selectedIndex + 1));

  return (
    <>
      <div className="filters">
        <label>
          Show
          <select
            value={filters.severity}
            onChange={(event) => onFilters({ ...filters, severity: event.target.value as SeverityFilter })}
          >
            <option value="all">All ({amount("all")})</option>
            <option value="error">Errors ({amount("error")})</option>
            <option value="warning">Warnings ({amount("warning")})</option>
          </select>
        </label>
        <label className="grow">
          Filter
          <input
            ref={searchBox}
            type="search"
            placeholder="Rule, problem or element"
            value={filters.text}
            onChange={(event) => onFilters({ ...filters, text: event.target.value })}
          />
        </label>
      </div>
      {shown.length === 0 ? (
        <div className="empty">
          <p>No findings match this filter.</p>
          <button type="button" onClick={() => onFilters({ severity: "all", text: "" })}>
            Clear filter
          </button>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="findings">
            <caption className="visually-hidden">Problems found in the message</caption>
            <thead>
              <tr>
                {COLUMNS.map(({ key, label }) => {
                  const active = sort.key === key;
                  return (
                    <th
                      key={key}
                      scope="col"
                      className={`col-${key}`}
                      aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                    >
                      <button type="button" onClick={() => onSort({ key, descending: active && !sort.descending })}>
                        {label}
                        <svg viewBox="0 0 8 8" aria-hidden="true" className={active ? "sort-mark" : "sort-mark idle"}>
                          <path d={active && sort.descending ? "M0 2h8L4 7Z" : "M0 6h8L4 1Z"} />
                        </svg>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((finding) => (
                // The button inside is what keyboards and screen readers use. The row only makes the target bigger.
                <tr
                  key={finding.id}
                  className={finding.id === selectedId ? "selected" : undefined}
                  onClick={() => onSelect(finding.id)}
                >
                  <td>
                    <SeverityBadge severity={finding.severity} />
                  </td>
                  <td className="col-line">{finding.line}</td>
                  <td className="mono">{finding.ruleId}</td>
                  <td>
                    <button type="button" className="row-button" aria-pressed={finding.id === selectedId}>
                      {finding.title}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length < shown.length && (
            <p className="more">
              Showing {rows.length} of {shown.length}.{" "}
              <button type="button" className="link" onClick={() => setLimit(rows.length + PAGE)}>
                Show {Math.min(PAGE, shown.length - rows.length)} more
              </button>
            </p>
          )}
        </div>
      )}
    </>
  );
}
