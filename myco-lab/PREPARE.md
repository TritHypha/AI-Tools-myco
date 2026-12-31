# Prepare controlled trials

Run either command from the Myco root. Input files live inside the project. Both modes are read-only and never execute an artifact.

~~~powershell
node myco-lab/prepare.mjs builds D:/example evidence/builds.json
node myco-lab/prepare.mjs schedule D:/example evidence/order.json
node --test myco-lab/prepare.test.mjs
~~~

## Compiled alternatives

~~~json
{"variants":[
  {"id":"a","role":"candidate","context":"abi1-build7-run9","artifact":"build/a.o"},
  {"id":"b","role":"candidate","context":"abi1-build7-run9","artifact":"build/b.o"},
  {"id":"copy","role":"control","context":"abi1-build7-run9","artifact":"build/copy.o"}
]}
~~~

Choose one context for a shared target, ABI, configuration, dependencies, link layout policy and measurement protocol. Full file bytes must match to reuse a candidate. Controls always run. All paths are project-relative regular files under the workspace limits. An optional lowercase SHA-256 `sha256` pins each file. A digest supplied without the file is a claim. Duplicate claims are flagged for review and both stay on the measurement list. An optional `textHash` is descriptive only. Equal instructions can hide different data or relocations. Time the final linked images when placement or link context differs. Never transfer correctness or publication approval based on a hash.

## Instruction or task reordering

~~~json
{"inputs":["x"],"outputs":["y"],"steps":[
  {"id":"load","reads":["x"],"writes":["temp"]},
  {"id":"use","reads":["temp"],"writes":["y"]},
  {"id":"other","reads":["x"],"writes":["temp"]}
],"order":["load","other","use"]}
~~~

Each step ID denotes a fixed operation. Its reads happen before its writes. The reference order declares the expected producer of every read and final output. The example identifies an overwrite of `temp` before `use`. Supply an exact permutation. Invalid references or incomplete orders fail closed. Declare all observable resources, including aliases, flags, memory regions and side effects. This model assumes straight-line execution and complete dependency declarations. It cannot infer instruction semantics, floating-point equivalence or actual execution performance. Add native tests with protected inputs and known failures.

Exit 0 indicates a completed plan or preserved dependencies. Exit 1 indicates a reported duplicate claim needing review or a changed dependency. Exit 2 indicates invalid input. The result includes every trial or issue for the project to save in its own evidence directory.
