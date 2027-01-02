# Offline browser observations

Run `myco-visual-capture PROJECT PLAN work/OUTPUT.json` with Python Playwright and the chosen Chromium channel already installed. Set `MYCO_VISUAL_PYTHON` to select Python. Run trusted local project pages with explicit inputs. Use `myco-visual-verify` to compare the observations against expectations derived independently.

A schema 1 plan declares `channel` (`chromium`, `msedge`, or `chrome`), local `inputs`, viewport `contexts` with `id`, `width` and `height`, and `cases`. Each case declares an `id`, an HTML `page`, `actions`, and named `fields`. An action has a selector and one of `click: true`, `press: "Home"` or `select: "value"`. Each case starts with a new page. Capture includes input hashes and browser version in an adjacent receipt. Add the producer plan itself to the verifier's expected input list.

Each reading selects one visible element. Use `text`, `value` or `checked` for the existing readings. Use `attribute` for a named DOM attribute such as `aria-pressed` or the identity of a highlighted item. The value is returned as exact text. A missing attribute fails the capture.

```json
{"selector":".chart .highlighted","read":"attribute","attribute":"data-series"}
```

DOM readings establish that specified values and controls appear at the captured states. Review layout, chart geometry and the underlying mathematics with separate checks. [Guide to comparing positions and identities](../project-support/INDEPENDENT-VISUAL-INVESTIGATION.md#check-position-as-well-as-identity)

For a regression test, give two different selections the same text count and capture the ID of the active mark. Exercise a missing attribute separately. An empty attribute value should survive as an empty string. With Python Playwright and Edge installed, run the following from the shared checkout.

~~~powershell
python -I -B myco-visual-verify/test_capture.py
~~~
