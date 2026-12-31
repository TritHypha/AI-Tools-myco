# Check numbers printed in a document

Use this tool when a reader must reproduce a product from a report. It checks the fields you select and looks for the smallest decimal place count that keeps the rounded answer unchanged. It reads plain text or Markdown and a JSON reference. It does not interpret free-form equations.

## Try a panel area calculation

1. Create a project folder and a subfolder named .myco-records.
2. Save the following single line in panel.md in the project folder.

~~~text
Panel 2.004 m × 3.000 m gives 6.0 m².
~~~

3. Save this JSON as source.json in the same folder. Use decimal strings so that trailing zeros survive.

~~~json
{"length":"2.0035","width":"3.0000","area":"6.01050"}
~~~

4. Review the reference. Run this command from the project folder in PowerShell to obtain its file digest.

~~~powershell
(Get-FileHash .\source.json -Algorithm SHA256).Hash.ToLowerInvariant()
~~~

5. Save this plan in .myco-records/documents.json. Replace DIGEST with the lowercase digest.

~~~json
{
  "schema": 1, "source": "source.json", "sha256": "DIGEST",
  "documents": [{"id":"sheet","file":"panel.md","plan":"area"}],
  "plans": {
    "area": {
      "lines": ["Panel {x} m × {y} m gives {z} m²."],
      "fields": {
        "x": {"path":["length"]},
        "y": {"path":["width"]},
        "z": {"path":["area"],"places":1}
      },
      "products": [{"id":"area","inputs":["x","y"],"output":"z"}]
    }
  }
}
~~~

6. From the Myco checkout run the following command. Replace PROJECT with the project folder.

~~~powershell
node myco-numerics/document-cli.mjs PROJECT
~~~

An installed project can run `myco-document PROJECT`. An optional second argument selects another project-relative plan file. The example matches three fields. Two decimal places on both dimensions suffice to obtain 6.0 at one decimal place.

## Interpret the result

Every template must match exactly one complete line. Literal text, operators and units are part of the match. Each placeholder names one plain decimal or integer. Use unique lowercase field names. A path lists literal JSON keys. Set places to require a fixed count. Otherwise the reference is rounded to the printed precision using ties to even. Optional half set to true divides a nonnegative reference by two before comparison.

Each product multiplies the printed inputs and scales the product by optional exact decimal strings numerator and denominator, both defaulting to "1". Enter exact constants in the scale. Each input represents an independent closed interval extending half a unit either way in its last place. The entire product range must lie strictly inside the rounding interval of the reference answer. Touching an endpoint requires review. This conservative rule avoids depending on how ties are handled. It assumes nearest rounding, ignores correlations and does not model experimental uncertainty.

The calculator tries 0 through maxPlaces (default 40, at most 255), capped by available reference decimal places. It tests each count separately. The common result uses the same count for every operand. Each minimum entry varies one operand while holding the other printed operands fixed. Do not combine those individual minima without testing again. Null means no count passed within the search. The API `minimumPrecision({inputs:[{source:"2.0035",printed:"2.004"}],answer:"2.0"})` is exported from `myco/numerics/printed`.

Exit 0 means the mapped fields and products matched. Exit 1 means a field differs or a range needs review. Exit 2 indicates incomplete input, changed reference bytes, a missing line or another error. Inspect the error before using an older report. Each completed run replaces .myco-hub/document-precision/latest.json locally. The report includes file hashes and line numbers. Keep the approved plan under review because it defines the calculation. Never change a reference digest simply to clear an alert.

See the [technical writing guide](../project-support/TECHNICAL-WRITING.md) for a separate reader check.
