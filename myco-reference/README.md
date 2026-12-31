# Myco Reference

Use the offline catalogue to find a source or check links in a draft. Run `node myco-reference/cli.mjs PROJECT` from the shared checkout. After installation use `myco-reference PROJECT` and `myco-reference PROJECT search Intel floating`. Search does not fetch URLs or write a report.

Create PROJECT/.myco-records/reference.json. To search only the [shared catalogue](library.json), start with `{"schema":1}`. Set library to false to use only project records. For example, save this plan and replace DIGEST with the reviewed file's lowercase SHA-256.

~~~json
{
  "schema":1,
  "documents":["manual.md"],
  "entries":[{
    "id":"sensor","title":"Sensor limits","publisher":"Example Lab",
    "locator":"Section 2","access":"private","use":"Local team only",
    "file":"notes/sensor.md","sha256":"DIGEST","indexText":true,
    "fragments":["limits"],"requiredFragments":["limits"]
  }],
  "required":["sensor"]
}
~~~

A source needs a file or an HTTP(S) url. Use access values private, licensed, public-link or catalogue. Record permission limits in use. Access labels describe policy and cannot grant rights. Only enable indexText for approved local TXT, CSV or Markdown files. Search terms must all occur in metadata or the same line of permitted text. A changed text digest blocks lookup. Search can display private excerpts in the terminal.

Checks match simple inline Markdown link targets. Resolve relative paths from the citing file and compare local digests. Use directory to map a folder link ending in / to its pinned inventory. Optional fragments list accepted local anchors, requiredFragments list those that must appear. Required citations apply across the configured documents together. Remote URLs match literally after URL normalization. Record remote fragments as part of the URL. Nested parentheses, reference-style links, HTML and code are outside this simple parser's scope. A successful match does not prove availability, page content, attribution or reuse rights.

The cache .myco-hub/reference/latest.json records metadata, citation locations and digests. No source bodies are copied there. Exit 0 means no configured issues, 1 requests review and 2 means incomplete. The [Hub](../myco-hub/README.md) shows the latest status without re-running the audit. Run it again after library, project or tool changes. Keep credentials out of metadata.

## Check the glossary in both directions

Set languageTerms to true and add reference IDs to [Language terms](../myco-language/README.md). The tools read the same glossary and catalogue, even when one cache is missing. Reference checks that the ID exists and that each assigned document cites the source. Language shows the location beside the relevant prompt. An altered local file or missing citation requires review. The test checks the presence of a citation in the same document. It cannot determine which sentence it supports. Always check context, edition, permissions and meaning separately.
