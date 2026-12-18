// Accent folding must not change how plain-ASCII queries rank English records. The expected lists below were taken
// from search before folding was added. Queries whose words also appear accented ("cafe", "zoe", "resume") gain the
// accented records and keep every earlier result; as the word becomes more common its weight drops, so the order of
// the earlier results may shift.
import { describe, expect, it } from "vitest";
import { search } from "../../src/search.js";
import { ENGLISH } from "./search-english.fixture.js";

const BEFORE: Record<string, string[]> = {
  loan: ["tasks/Sign the loan guarantee.md", "daily/2026-12-10.md", "people/Zoe Park.md", "companies/Northwind Bank.md", "meetings/2026-12-01 Bank call.md"],
  guarantee: ["tasks/Sign the loan guarantee.md", "companies/Northwind Bank.md", "meetings/2026-12-01 Bank call.md", "projects/Atlas/Budget.md", "people/Priya Shah.md"],
  "loan guarantee": ["tasks/Sign the loan guarantee.md", "companies/Northwind Bank.md", "meetings/2026-12-01 Bank call.md", "projects/Atlas/Budget.md", "people/Priya Shah.md"],
  budget: ["projects/Atlas/Budget.md", "people/Zoe Park.md", "tasks/Review cafe quote.md"],
  Atlas: ["projects/Atlas/Budget.md", "projects/Atlas/Atlas.md", "tasks/Sign the loan guarantee.md", "companies/Northwind Bank.md", "people/Zoë Martin.md"],
  "bank OR lender": ["companies/Northwind Bank.md", "meetings/2026-12-01 Bank call.md", "projects/Atlas/Atlas.md", "daily/2026-12-10.md", "people/Priya Shah.md"],
  "\"term sheet\"": ["meetings/2026-12-01 Bank call.md", "projects/Atlas/Atlas.md"],
  "quot*": ["tasks/Review cafe quote.md", "companies/Cafe Supplies Ltd.md"],
  priya: ["people/Priya Shah.md", "companies/Northwind Bank.md", "meetings/2026-12-01 Bank call.md", "projects/Atlas/Atlas.md"],
};
const GAINS: Record<string, { before: string[]; added: string[] }> = {
  cafe: { before: ["companies/Cafe Supplies Ltd.md", "tasks/Review cafe quote.md", "research/2026-11-20 Cafe market.md"], added: ["projects/Atlas/Atlas.md", "projects/Atlas/Budget.md", "people/Zoë Martin.md", "daily/2026-12-10.md"] },
  zoe: { before: ["people/Zoe Park.md"], added: ["people/Zoë Martin.md"] },
  resume: { before: [], added: ["people/Zoë Martin.md", "research/2026-11-20 Cafe market.md"] },
};

describe("plain-ASCII search over English records", () => {
  it.each(Object.entries(BEFORE))("%s ranks exactly as before accent folding", (q, want) => {
    expect(search(ENGLISH, q, { limit: 5 }).hits.map(h => h.path)).toEqual(want);
  });

  it.each(Object.entries(GAINS))("%s keeps every earlier result and only adds the accented records", (q, { before, added }) => {
    const got = search(ENGLISH, q, { limit: 20 }).hits.map(h => h.path);
    expect(got.filter(p => before.includes(p)).sort()).toEqual([...before].sort());
    expect(got.filter(p => !before.includes(p)).sort()).toEqual([...added].sort());
  });

  it("still finds accented words when the query has the accents", () => {
    expect(search(ENGLISH, "Zoë", { limit: 5 }).hits.map(h => h.path)).toContain("people/Zoë Martin.md");
    expect(search(ENGLISH, "résumé", { limit: 5 }).hits.map(h => h.path)).toContain("people/Zoë Martin.md");
  });
});
