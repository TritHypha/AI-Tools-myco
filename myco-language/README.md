# Myco Language

Run `node myco-language/cli.mjs PROJECT` from the Myco checkout or use `myco-language PROJECT` after installation. An optional last argument overrides the configured profile. Create PROJECT/.myco-records/language.json with a plan such as

~~~json
{
  "schema": 1,
  "profile": "procedure",
  "documents": ["manual.md"],
  "known": ["USB"],
  "terms": [{"term":"pressure","definition":"force per unit area","alternatives":["loading"]}],
  "ambiguous": ["as needed"],
  "symbols": ["Δ"]
}
~~~

Choose exposition for a mixed audience, technical for specialist material or procedure for instructions. The default sentence prompts start above 28, 35 and 20 words respectively. Override with maxWords. These are project heuristics. No profile certifies a standard. Use the [writing guide](../project-support/TECHNICAL-WRITING.md) when evaluating prompts.

The English scanner looks for configured terms, explanation phrases, abbreviations, ambiguous references and symbols. It checks sentences within individual lines and skips fenced code and inline backtick spans. It recognizes simple initial-letter expansions. Symbols require human review unless listed in known. A definition phrase elsewhere on the same line can satisfy a prompt. Tables and headings have vocabulary checks only. Complex Markdown, hard-wrapped sentences and mathematical notation need manual review.

Reports include exact line numbers. A prompt is a question for an editor. It does not establish reader difficulty. Exit 0 means clear under these rules, 1 means review and 2 means the check was incomplete. Each run replaces .myco-hub/language/latest.json. Hub reads the result locally and checks input hashes on refresh. Keep plans in .myco-records and rerun after changing tools or inputs.

## Connect an editor prompt to a source

Add `"reference":"sensor"` to the pressure term in the example above. Set `"languageTerms":true` in [reference.json](../myco-reference/README.md) and register sensor there. By default the citation is required in each selected document. Use a term's documents array to limit both its check and citation requirement to listed files. A term can supply a more precise locator. A locator is a human-authored pointer.

Run the Language CLI. Open .myco-hub/language/editor.md for a printable review sheet. The CLI reads the current catalogue and citation targets directly. It does not rely on a previous Reference result. Prompts identify the term, related record, location and citation line. Review the original before drafting a definition. Preserve the source wording where exact notation matters. The generated sheet is private and is replaced on each run.
