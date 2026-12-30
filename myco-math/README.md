
## Incremental review and visualisation

All input files are relative to PROJECT. Use --graph to see each step's direct parents. The JS function plan(record) returns parents, initial and revise(patch). It retains the last successful evaluation in memory. A patch can only replace existing literal variables. Revisions recompute their transitive dependents in declaration order. A failed calculation rolls back. A target mismatch remains inspectable. Start a new plan after any change to operations or expectations.

~~~powershell
node myco-math/cli.mjs PROJECT invoice --graph
'{"units":"4"}' | Add-Content PROJECT/patch.json
node myco-math/cli.mjs PROJECT invoice --revise patch.json
'{"variable":"units","values":["1","2","3","4"]}' | Set-Content PROJECT/samples.json
node myco-math/cli.mjs PROJECT invoice --explore samples.json | Set-Content -Encoding utf8 PROJECT/explore.html
~~~

Open the HTML locally. It includes the original and up to 64 precomputed scenarios. The arrows show dependencies. Recalculation counts compare each sample with its preceding valid calculation in file order. Generating the page can succeed with invalid scenarios, which display errors.

## Retrieve formula context

Use --find "triangle area" for up to five lexical matches with definitions, source pointers and missing terms. Dotted identifiers must match as whole tokens. Use --formula area to export the example as a record. Built-ins cover mean, area, det and taylor. Recalculate targets independently when changing an example. Search is local and sends no prompts.

Add an optional array in .myco-records/math-library.json. Each entry has key, definition, record and source. The key must equal the math record ID and be unique across both libraries. Set source.file to a relative UTF-8 text path, source.sha256 to the lowercase SHA-256 of the file bytes and source.anchor to a verbatim excerpt. The loader rejects changed files, absent excerpts and failed arithmetic examples. A source match cannot establish that an interpretation is correct.

## Optional engines

The core and HTML commands only need Node. For Python use a project virtual environment. Tested with Python 3.12. The first vocabulary installation requires network access. Use a separate trusted Lean 4 executable for formal checks, tested with 4.22.0.

~~~powershell
python -m venv PROJECT/.math-env
$env:MYCO_MATH_PYTHON = (Resolve-Path PROJECT/.math-env/Scripts/python.exe).Path
& $env:MYCO_MATH_PYTHON -m pip install sympy==1.14.0 tiktoken==0.14.0
$env:TIKTOKEN_CACHE_DIR = Join-Path (Resolve-Path PROJECT) '.math-tokens'
& $env:MYCO_MATH_PYTHON -c "import tiktoken; tiktoken.get_encoding('o200k_base')"
$env:MYCO_MATH_LEAN = (Get-Command lean).Source
node myco-math/cli.mjs PROJECT --all --audit
node myco-math/cli.mjs PROJECT --all --tokens
node myco-math/cli.mjs PROJECT invoice --lean-source
node myco-math/cli.mjs PROJECT invoice --lean
node --test myco-hub/test/math-advanced.test.mjs
~~~

- --audit reruns every step using Fraction and SymPy determinants. Differences indicate engine disagreement. Failed worksheet targets remain visible even when the engines agree.
- --lean checks generated closed rational comparisons against both computed and expected values. False comparisons are checked as false. Inspect the generated translation separately. Literal natural exponents and factorial inputs and determinants through order four are supported. Timeouts and unsupported inputs exit 1. These checks establish individual arithmetic results under supplied inputs. Model assumptions and general theorems require separate review.
- --tokens measures the minified full and compact JSON with o200k_base, excluding trailing newlines, prompts, tool wrappers and model replies. It requires a preinstalled vocabulary and reports payload counts only.
- --symbolic identity.json accepts e.g. {"left":["power","$x",2],"right":["product","$x","$x"]}. SymPy expands polynomials with up to four symbols, total degree 12, binary sum, difference, product and integer powers 1–8. A nonzero difference exits 2.
- --interval bounds.json accepts e.g. {"digits":40,"expression":["divide",["sqrt","2"],["range","3","4"]]}. Exact rational endpoints support sum, difference, product, divide and nonnegative square roots. Square roots and output round outwards to 1–250 decimal places. Zero-containing divisors fail. Repeated variables can widen enclosures. Supply uncertainty explicitly.

Keep environments, caches and sensitive reports out of version control. Optional tests run when the corresponding environment variables are set.
