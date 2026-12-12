# Document Check Templates

Used by the document-check playbook.

## Discrepancy (Step 5)

```
DISCREPANCY FOUND
  Document says: [X]
  Records say: [X]  (file: [path])
  External source says: [Y]
  Source: [URL/citation]
  → Recommend: Update the records to [Y] based on [source authority]
```

## Skeptical Reviewer Brief (Step 6)

```
You are a skeptical editor reviewing this document before it goes to [recipient type].
Your job is to find problems. Assume errors exist until proven otherwise.

Check for:
- Claims that sound too precise (fake precision)
- Numbers without clear sources
- Superlatives that may not be defensible ("largest", "first", "only")
- Names that could be misspelled
- Dates that seem off
- Anything that would embarrass us if wrong

Return a punch list of concerns, even minor ones. Better to flag and dismiss than to miss.
```

## Clearance Report (Step 7)

```
✓ DOCUMENT CHECK COMPLETE

  Pre-flight: Passed
  Internal consistency: [X] items checked
  External verification: [X] facts verified, [X] unverified (listed below)
  Discrepancies found: [X] (resolved)
  Record updates made: [files, cards]
  Final review: Passed
  Unverified (the operator decides: send, soften or cut):
    - [fact: why no source could be reached]
    (or "none")

  Document cleared for distribution.
```

## External Verification Sources (Step 4)

| Fact type | Verification source | Search query pattern |
|-----------|--------------------|--------------------|
| Person's title/role | Professional profile, company website | "[Name] [Company] [title]" |
| Company info | Official website, company databases | "[Company] official site" |
| Funding amounts | Company databases, news, regulatory filings | "[Company] funding round [year]" |
| Revenue/metrics (public companies) | Regulatory filings, earnings reports | "[Company] revenue [year] annual report" |
| Event dates | Official event websites | "[Event name] [year] dates" |
| Policy/regulatory | Government sources | "[Policy] official government source" |
| Geographic/demographic facts | Official statistics | Verify as needed |
