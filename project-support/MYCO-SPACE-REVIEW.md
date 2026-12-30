# Review storage and Git exclusions with Myco Space

[Readiness plan and controls](MYCO-SPACE-PLAN.md) · [Exact release payload](RELEASE-AND-SCORING.md#check-the-exact-payload)

Use this review when freeing disk space, setting up Git, changing ignore rules or preparing files for another person. A project scan showed why these decisions need separate checks. An ignored tool installation supported offline verification, while original media remained eligible for Git. Only a small part of the ignored data was recognisable as disposable cache.

## Refresh the local inventory

Run these PowerShell commands from the selected project root. Adjust the shared checkout location if needed. The [tool guide](../myco-space/README.md) describes the classifications and requirements.

~~~powershell
$project = (Get-Location).Path
$myco = Join-Path $HOME 'Documents\GitHub\subprojects\myco'
node (Join-Path $myco 'myco-space\cli.mjs') $project
if ($LASTEXITCODE -ne 0) { throw 'Scan failed. A previous report may be stale.' }
Start-Process (Join-Path $project '.myco-space\index.html')
~~~

The scan refreshes a private report and `.myco-space/inventory.json`. It leaves project files, existing ignore rules and the Git index unchanged. Keep this folder out of discovery indexes and release archives. Its own ignore rule covers ordinary Git addition only.

Check the timestamp, selected root and skipped paths. Linked directories, nested repositories and unreadable paths can leave gaps. Review them separately when relevant and authorised. The report excludes Git metadata and its own cache.

## Decide what can be removed

1. Open **Storage by reason**. Review **Cache candidates** first, then **Review first**. Combine the cleanup and Git filters to inspect their intersection. Adding their totals counts some files twice.
2. Check the purpose and recovery path for each proposed group. For example, confirm that an offline dependency can be reinstalled, or rebuild a sample index from preserved inputs in a disposable location. Preserve original media, private records, frozen packages, receipts and traces that capture a past run.
3. Record the proposed paths and uncertainty before any authorised cleanup. A scan grants no deletion permission. Logical bytes can differ from free space recovered because of shared storage, compression or sparse files.
4. After cleanup, rerun the project verifier and refresh the inventory. Measure free space on the same volume before and after if reporting actual savings. Record anything that could not be restored or checked.

## Decide what could be shared

| Report finding | Next check |
|---|---|
| **Preview** with **Would ignore** or **Eligible** | Only project ignore files were evaluated. Review original media, datasets and private notes under Eligible. Refresh after Git setup to check actual tracking and local exclusions. |
| **Tracked despite rule** | Inspect the index and relevant history. Adding an ignore rule leaves existing tracked files and earlier commits intact. |
| **Ignored** | Check whether the project needs a backup or a reproducible installation. A private archive or packaging script can still copy ignored files. |
| **Untracked** | Review the intended addition explicitly. Ordinary bulk staging can include these paths. |

In a working tree, inspect the planned commit from the repository root. These commands also reveal staged deletions that a scan of existing files cannot show.

~~~powershell
git status --short --untracked-files=all
git diff --cached --name-status
~~~

A push transfers commits. Check the outgoing commits when reviewing publication scope. For a ZIP or other deliverable, compare the actual archive entries with the intended list. Review any unexpected files and missing runtime dependencies before sharing.

## Compare changes and check a deliverable

Use a new snapshot name for each baseline. The commands below use the project and checkout variables above. Replace the example paths and names before running.

~~~powershell
$space = Join-Path $myco 'myco-space\cli.mjs'
node $space $project --save before
node $space $project --compare before --save after
node $space $project --history
node $space $project --release intended.json package.zip
~~~

Prepare the expected list independently. Include every shipped file, including a checksum list when present. Inspect the report on exit 2. On exit 1, correct the input or tool failure before relying on any previous report. A release match does not authorise a submission.

For equal-length edits and repeat scans, opt into [scoped content checks](../myco-space/README.md#compare-content-and-reduce-repeat-reads). Compare against a fresh run with stable inputs. Keep the compressed history under .myco-space private. Each scan replaces the latest report, so record the release decision and archive digest before refreshing.

## Recover a report or review history

In Hub expand Storage & Git. The panel reads the last committed inventory, never starts a scan and warns about partial or stale results. Check the scan ID in the private report before acting. With no active writer, use `myco-space PROJECT --recover` to rebuild the last committed exports. This does not restore project files.

Use `myco-space PROJECT --retain 3 baseline` to preview keeping the three most recent snapshots plus the example pin. Pass every protected name on each preview. Preserve source material and referenced traces even when the corresponding history looks replaceable. An unavailable dependency blocks cleanup of its only usable copy.

## Leave a short private receipt

Record the scan date, mode, scope and skipped paths. Summarise candidate bytes separately from measured savings. Identify protected items, recovery checks, Git exceptions, package review and outstanding decisions. Keep the full inventory in the project and share only reviewed findings.

[Project support](README.md) · [Handoff workflow](MYCO-REVIEW-WORKFLOW.md#prepare-a-handoff)
