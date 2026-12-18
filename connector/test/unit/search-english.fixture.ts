// English records in the shape of a long-running Harold, with a few accented loanwords and names mixed in,
// for checking that accent folding leaves plain-ASCII search ranking unchanged.
export const ENGLISH: Map<string, string> = new Map([
  ["projects/Atlas/Atlas.md", "---\ntype: project\nlast_updated: 2026-12-10\n---\n# Atlas\n\n## Current Status\n\n- **Phase:** Financing\n- **Waiting on:** Jordan to sign the loan guarantee\n- **Next step:** Send the term sheet to the bank\n\nThe bank loan covers the café fit-out. See [[Priya Shah]] and [[Northwind Bank]].\n"],
  ["projects/Atlas/Budget.md", "# Atlas budget\n\nLoan drawdown schedule, café equipment, contingency. The guarantee is personal.\n"],
  ["people/Priya Shah.md", "---\ntype: person\nlast_updated: 2026-11-30\n---\n# Priya Shah\n\nRelationship manager at [[Northwind Bank]]. Handles the Atlas loan and guarantee paperwork.\n"],
  ["people/Zoë Martin.md", "# Zoë Martin\n\nDesigner for the café. Sent her résumé and portfolio. Works with Atlas on the fit-out.\n"],
  ["people/Zoe Park.md", "# Zoe Park\n\nAccountant. Reviews the loan model and the budget each quarter.\n"],
  ["companies/Northwind Bank.md", "# Northwind Bank\n\nLender for Atlas. Loan, guarantee, covenants. Contact: [[Priya Shah]].\n"],
  ["companies/Cafe Supplies Ltd.md", "# Cafe Supplies Ltd\n\nEquipment supplier. Quote for espresso machines and the cafe counter.\n"],
  ["tasks/Sign the loan guarantee.md", "---\nid: H-12\nstatus: open\nproject: Atlas\n---\n# Sign the loan guarantee\n\nJordan signs the personal guarantee for the Atlas loan.\n"],
  ["tasks/Review cafe quote.md", "---\nid: H-13\nstatus: open\nproject: Atlas\n---\n# Review cafe quote\n\nCompare the Cafe Supplies quote with the budget.\n"],
  ["meetings/2026-12-01 Bank call.md", "# Bank call\n\nDiscussed the loan, the guarantee and covenants with Priya. Next: term sheet.\n"],
  ["research/2026-11-20 Cafe market.md", "# Cafe market\n\nCafé openings in the area rose last year. Rents, footfall, résumé of competitors.\n"],
  ["daily/2026-12-10.md", "# 2026-12-10\n\n- Loan call with the bank.\n- Café designer sent drawings.\n"],
]);
export const QUERIES = ["loan", "guarantee", "loan guarantee", "cafe", "budget", "zoe", "resume", "Atlas", "bank OR lender", "\"term sheet\"", "quot*", "priya"];
