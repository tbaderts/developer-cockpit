# docs-check

Checks that the repository's documentation is complete, linked and in step with the code. No
dependencies: plain Node.js 22.

```bash
node scripts/docs-check/docs-check.mjs                     # check this repository
node scripts/docs-check/docs-check.mjs --root <dir> --config <file>
```

Exit codes: `0` no findings, `1` findings (one line each: `ERROR <file> [<RULE>]: <message>`),
`2` bad usage or an unreadable config. CI runs it in the `docs` job of
[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml); `test/docs/docsCheck.test.ts` proves
each rule on the fixtures in `test/fixtures/docs-check/` and runs it on the repository.

## Rules

What each rule looks at is set in [`docs-check.config.json`](docs-check.config.json).

| Rule | Fails when |
|---|---|
| `MISSING` | A configured file (the README, a source file, the docs index) or a file listed in `required` (`LICENSE`) does not exist. |
| `SECTIONS` | The README lacks one of the required `##` sections (`readme.sections`), or a section in `readme.sectionLinks` does not link its file (`## License` must link `LICENSE`). |
| `SVG-COUNT` | The README embeds fewer than `readme.minSvg` repository-local SVGs. |
| `SVG-RULES` | An SVG embedded in the README or `spec/*.md` is not well-formed, has no `viewBox`, or contains a script, `foreignObject`, `<image>`, an `on…=` handler or an external `href`, or has no background (it must read on light and dark themes). |
| `LINKS` | A relative link, image or reference-style definition (`[label]: path`) in a checked document points at a file that does not exist, or differs from it in case (which works on Windows but breaks on GitHub). Links in code blocks and external links are skipped. |
| `RETIRED` | A live document mentions a retired term (names from before the cockpit became project-neutral). |
| `ABSENT` | A file that must not exist does (for example `spec/disclaim.txt`). |
| `VIEWS` | A sidebar label from `NAV_ITEMS` in `src/renderer/stores/navigation.ts` is not in the README's Features section. |
| `CONFIG-KEYS` | A top-level key of `projectConfigSchema` in `src/shared/projectConfig.ts` is not in the README's Configuration section, in backticks. |
| `INDEX` | `spec/README.md` does not link every `spec/*.md`, or `cockpit.yaml` → `knowledgeBase.root` is not `spec`. |

`VIEWS` and `CONFIG-KEYS` read the sources as text. If `NAV_ITEMS` or the schema changes shape,
the test "the source parsers match the real NAV_ITEMS and schema" fails, so the check cannot go
quietly blind.

## Fixing a finding

- **VIEWS or CONFIG-KEYS:** a view or a `cockpit.yaml` key was added. Describe it in the README
  (Features table or Configuration table) and in `spec/03-views.md` or `spec/04-data-model.md`.
- **INDEX:** add the new document to the table in `spec/README.md`.
- **RETIRED:** reword. If a term is legitimately needed again, remove it from `retiredTerms` in
  the config in the same ticket and say why in its design.

## Writing a diagram that passes

Diagrams are hand-written SVG in `spec/images/`, so they diff and review like code.

- Root `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" role="img" aria-label="…">`.
- First drawn element: a full-size white `<rect>`, so the diagram reads on GitHub's dark theme.
- Text only in `<text>`, font `Segoe UI, Inter, Helvetica, Arial, sans-serif`; no web fonts.
- No scripts, event handlers, `foreignObject`, embedded images or links to other files.
- Colours by group: blue `#2563EB`, violet `#7C3AED`, teal `#0F766E`, amber `#D97706`,
  slate `#64748B`.
- Embed with `![alt text](spec/images/<name>.svg)` (or `<img src=… alt=…>`), always with alt text.

The logo files (`banner.svg`, `logo-*.svg`, `link-preview.svg`, `icon.svg`) are not diagrams: they have
their own colours, and the name is drawn as outlines. `test/docs/brand.test.ts` checks them.
