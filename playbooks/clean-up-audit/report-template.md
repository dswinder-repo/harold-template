# Clean-Up Audit Report Template

Used by the clean-up audit, Step 13, written into `daily/YYYY-MM-DD Full Audit.md`.

```
## Clean-Up Audit: [Month Year]

**Run date:** [YYYY-MM-DD]
**Run by:** Harold

### Summary

| Category | Status | Issues found | Actions taken |
|----------|--------|--------------|---------------|
| Date freshness | OK / Warn / Fail | [n] | [brief] |
| Name consistency | OK / Warn / Fail | [n] | [brief] |
| Cross-file consistency | OK / Warn / Fail | [n] | [brief] |
| Orphaned files | OK / Warn / Fail | [n] | [brief] |
| Link integrity | OK / Warn / Fail | [n] | [brief] |
| Task sync | OK / Warn / Fail | [n] | [brief] |
| External references | OK / Warn / Fail | [n] | [brief] |
| Records hygiene | OK / Warn / Fail | [n] | [brief] |
| Card consistency | OK / Warn / Fail / Skipped | [n] | [brief] |
| Size budgets (Step 11) | OK / Warn | [n files over budget] | [moved or listed] |
| Project records (Step 11a) | OK / Warn | [pages over budget] | before → after: [each page's measures from `harold_check` with `scope: "project-pages"`]; [pages tidied, pages handed to their managers, entries archived] |
| Fix list | OK / Warn | [n open] | [oldest] |
| Role and playbook review (Step 12a) | OK / Warn | [n] | [merged, retired, flagged: one plain line each] |
| Loose sources | [n] moved | | |

### Issues found

1. [Issue] - [file] - [action taken]

### Recommendations

- [Structural improvements]
- [New error patterns to watch]

### Next check

Next audit: [the next 1st or 15th].
```
