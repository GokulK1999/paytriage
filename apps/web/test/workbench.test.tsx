// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Workbench } from "../src/workbench/Workbench";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const start = () => {
  render(<Workbench active />);
  return userEvent.setup();
};
const heading = () => screen.getByRole("heading", { level: 2, name: /problems found|error|warning/ }).textContent;
const detail = () => within(screen.getByRole("article"));
const selectedLine = () => document.querySelector(".line.selected")?.getAttribute("data-line");
const ask = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Ask a model to explain" }));

function answerWith(ids: string[], source = "test/model:free") {
  const body = {
    explanations: ids.map((findingId) => ({
      findingId,
      explanation: `Model text for ${findingId}`,
      fix: { kind: "confirm_with_sender", path: "/x", text: "Ask the sender." },
      source,
    })),
  };
  const fake = vi.fn(() => Promise.resolve(Response.json(body)));
  vi.stubGlobal("fetch", fake);
  return fake;
}
const ALL = ["BIC-001#1", "AMT-001#1", "ID-003#1"];

describe("Workbench", () => {
  it("shows the first finding with its line, without a network", () => {
    const fake = answerWith(ALL);
    start();
    expect(heading()).toBe("3 errors");
    expect(detail().getByText("BIC-001#1")).toBeTruthy();
    expect(detail().getByText("Standard text for this rule. No model was used.")).toBeTruthy();
    expect(selectedLine()).toBe("35");
    expect(fake).not.toHaveBeenCalled();
  });

  it("highlights the line of the finding that is clicked", async () => {
    const user = start();
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: /UETR/ }));
    expect(selectedLine()).toBe("84");
  });

  it("moves through the findings with j and k", async () => {
    const user = start();
    await user.keyboard("j");
    expect(selectedLine()).toBe("52");
    await user.keyboard("k");
    expect(selectedLine()).toBe("35");
  });

  it("does not treat typing in the filter as a shortcut", async () => {
    const user = start();
    await user.keyboard("/");
    await user.keyboard("jjj");
    expect(selectedLine()).toBe("35");
    expect(screen.getByText("No findings match this filter.")).toBeTruthy();
  });

  it("says what a clean result does not prove", async () => {
    const user = start();
    await user.selectOptions(screen.getByLabelText("Sample"), "valid-single");
    expect(heading()).toBe("No problems found");
    expect(screen.getByText(/does not prove that a bank would accept/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask a model to explain" })).toBeNull();
  });

  it("checks a pasted message", async () => {
    const user = start();
    await user.click(screen.getByRole("button", { name: "Paste or edit" }));
    // The old message starts selected, so this replaces it.
    await user.paste("<Document>");
    await user.click(screen.getByRole("button", { name: "Check message" }));
    expect(detail().getByText("PARSE-001#1")).toBeTruthy();
    expect(document.querySelectorAll(".line")).toHaveLength(1);
  });

  it("reports a duplicate only after the message was marked as processed", async () => {
    const user = start();
    await user.selectOptions(screen.getByLabelText("Sample"), "valid-single");
    await user.click(screen.getByRole("button", { name: "Mark this message as processed" }));
    expect(heading()).toBe("No problems found");
    await user.click(screen.getByRole("button", { name: "Check again" }));
    expect(detail().getByText("DUP-001#1")).toBeTruthy();
  });
});

describe("asking a model", () => {
  it("shows the model's text and names the model", async () => {
    answerWith(ALL);
    await ask(start());
    expect(await screen.findByText("Model text for BIC-001#1")).toBeTruthy();
    expect(detail().getByText("test/model:free")).toBeTruthy();
    expect(heading()).toBe("3 errors");
  });

  it.each([
    ["an invented finding", [...ALL, "FAKE-001#1"]],
    ["a missing finding", ["BIC-001#1", "AMT-001#1"]],
    ["a changed ID", ["BIC-001#1", "AMT-001#1", "FAKE-001#1"]],
  ])("discards an answer with %s", async (_name, ids) => {
    answerWith(ids);
    await ask(start());
    expect(await screen.findByText(/did not match the findings, so it was discarded/)).toBeTruthy();
    expect(screen.queryByText(/Model text/)).toBeNull();
    expect(heading()).toBe("3 errors");
  });

  it("says so when no model answered", async () => {
    answerWith(ALL, "template");
    await ask(start());
    expect(await screen.findByText(/No model gave an answer that passed our checks/)).toBeTruthy();
  });

  it.each([
    [() => Promise.reject(new TypeError("offline")), /The PayTriage API did not answer/],
    [() => Promise.resolve(new Response("", { status: 500 })), /The PayTriage API did not answer/],
    [() => Promise.resolve(Response.json({ error: {} }, { status: 500 })), /The API had an error/],
    [() => Promise.resolve(Response.json({ error: {} }, { status: 429 })), /Too many requests/],
  ])("keeps the findings when the request fails (%#)", async (answer, text) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    await ask(start());
    expect(await screen.findByText(text)).toBeTruthy();
    expect(detail().getByText("Standard text for this rule. No model was used.")).toBeTruthy();
  });

  it("ignores an answer for a message that is no longer open", async () => {
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (finish = resolve))));
    const user = start();
    await ask(user);
    await user.selectOptions(screen.getByLabelText("Sample"), "bic-too-short");
    finish(Response.json({ explanations: [] }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ask a model to explain" })).toBeTruthy());
    expect(screen.queryByText(/discarded/)).toBeNull();
  });
});
