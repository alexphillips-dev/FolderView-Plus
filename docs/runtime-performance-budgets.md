# Runtime performance budgets

## December 17 · dev 2026.12.17.04

### Startup, interaction and memory checks

Run the two profiles separately on an otherwise idle machine. Each profile uses an isolated Chromium fixture with shipped scripts and styles, a synthetic Unraid host and loopback API responses. No Unraid connection is required. Existing automatic job selection is unchanged.

```bash
node scripts/production_performance_benchmarks.mjs --profile=desktop
node scripts/production_performance_benchmarks.mjs --profile=phone
```

Each profile checks Settings, Docker, VM and Dashboard. It uses the normal German scenario with 100 folders and 500 members, split evenly across the two Dashboard widgets. Desktop uses a 1440 × 900 viewport. The 390 × 844 profile enables touch in desktop Chromium. It does not emulate slower phone hardware. The runner checks the rendered inventory, translations and script cache before accepting each result. It checks that the Settings workspace loads its required scripts while leaving the Setup Assistant, Bulk Move and FolderView3 tools on demand.

The runner writes JSON with individual samples plus a Markdown summary under `tmp/fixture-browser-artifacts/production-performance/{desktop,phone}/`. Each result is the median of three isolated browser contexts. Each context navigates twice on the same page, first cold and then warm. Standard startup ceilings still apply. The additional limits in `scripts/production_perf_profile_budgets.json` apply to each cache condition independently. They bound readiness, interaction, requests, response size, heap, listeners, observers and intervals. The profiles cannot rewrite the existing production baseline.

To compare an older build, use the same runner, helper files, fixture host scripts and locked test dependencies with that build's `src/` directory in an isolated checkout. Add `--collect` to the profile command to record historical observations without applying the new comparison thresholds. Functional checks and absolute startup ceilings remain active. Never use collection mode for candidate qualification.

### Comparison on the same machine

The table compares dev 2026.12.17.02 (`66044d14f`), .03 (`a5e91c56e`) and .04 in Chromium 160.0.8195.19. Values show **cold / warm** medians in milliseconds. The Settings interaction narrows the full list to one folder and clears the search. Other interactions expand and collapse the first folder in each widget, checking native member ownership. The interaction columns include the wait for browser frames.

| View | .02 ready | .03 ready | .04 ready | .02 interaction | .03 interaction | .04 interaction |
|---|---:|---:|---:|---:|---:|---:|
| desktop Settings | 414.6 / 387.9 | 390.3 / 368.6 | 394.2 / 339.9 | 844 / 832.8 | 760.9 / 747.7 | 158.5 / 147.2 |
| desktop Docker | 3281.8 / 3528.1 | 3135.4 / 3420 | 2443.2 / 2644.4 | 106.6 / 118.2 | 120.8 / 115.9 | 104.4 / 107.8 |
| desktop VM | 1276 / 1238 | 914.8 / 951.7 | 745.9 / 724.7 | 19.7 / 21.4 | 23 / 16.7 | 14.7 / 14.9 |
| desktop Dashboard | 747 / 699.5 | 734.6 / 702 | 516 / 482.6 | 48.2 / 53.3 | 51.1 / 51.2 | 53.4 / 59.5 |
| phone Settings | 420.9 / 374.6 | 328.1 / 326.8 | 311.3 / 302.1 | 177.5 / 174.4 | 103.5 / 98.2 | 90.9 / 101.5 |
| phone Docker | 3344.8 / 3537.8 | 3320 / 3567.3 | 2302.1 / 2557.1 | 97.8 / 110.5 | 103.6 / 107 | 92.3 / 92.9 |
| phone VM | 1192.9 / 1239.7 | 954.5 / 978.5 | 696.2 / 690.9 | 16.5 / 14.7 | 20 / 17.5 | 19.5 / 14.7 |
| phone Dashboard | 783.2 / 716.3 | 748.7 / 820 | 520 / 498.6 | 51.4 / 55.9 | 49.6 / 47.5 | 53.1 / 53.1 |

Desktop Settings readiness changed little from .03. Measuring table width once before styling the cells substantially reduced filtering work. Desktop Dashboard interaction and phone Settings warm interaction took slightly longer in this run. Three pairs cannot establish whether small differences are repeatable. Docker still takes more than two seconds at this workload.

### Resource observations for .04

Counts and encoded response sizes cover cold startup. Heap and thread CPU show **cold / warm** values. Response bytes cover subresources including API calls. Transfer bytes, including the effect of cache hits, are available separately in the JSON. DOM counts include host elements. Live observer counts use weak references, include the benchmark's observation overhead and do not indicate how many nodes are observed. Listener and heap readings come from Chromium after forced garbage collection. The fixture had no active repeating intervals at the sampling point.

CPU is renderer main-thread time as a percentage of one second after the post-ready observation window. Late initialization can fall inside that second. These samples do not measure server CPU, long-term idle load or memory leaks. The component test separately samples retained heap across 30 view switches. The existing automatic benchmark selection and 500-member dev limit remain in effect.

| View | Requests | Scripts | Body bytes | DOM elements | Observers | Listeners | Heap MiB | CPU % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| desktop Settings | 138 | 101 | 4172952 | 8308 | 6 | 691 | 7.24 / 7.20 | 0.04 / 0.03 |
| desktop Docker | 138 | 108 | 3920755 | 18203 | 11 | 203 | 10.78 / 10.72 | 0.02 / 0.03 |
| desktop VM | 95 | 74 | 2801552 | 14336 | 8 | 166 | 7.14 / 7.18 | 0.03 / 0.02 |
| desktop Dashboard | 109 | 82 | 2794121 | 4935 | 9 | 51 | 6.68 / 6.59 | 0.03 / 0.03 |
| phone Settings | 138 | 101 | 4172952 | 7008 | 6 | 491 | 7.16 / 7.12 | 0.04 / 0.04 |
| phone Docker | 138 | 108 | 3920755 | 18203 | 11 | 203 | 10.72 / 10.89 | 0.02 / 0.03 |
| phone VM | 95 | 74 | 2801552 | 14336 | 8 | 166 | 7.15 / 7.08 | 0.02 / 0.03 |
| phone Dashboard | 109 | 82 | 2794121 | 4935 | 9 | 51 | 6.73 / 6.68 | 0.03 / 0.03 |

### Static asset accounting

The size guard already failed on both .02 and .03. To separate prior growth from this update, the measurements below use the last asset budget commit `82ac2fc7c` and the published .03 tree. Both source snapshots were measured with Node 24.14.1 and the repository's per-file gzip level 9 script. Only the signed differences for the failing counters were applied to `scripts/perf_baseline.json`.

| Counter | 82ac2fc7c | .03 | Change in bytes |
|---|---:|---:|---:|
| All JavaScript gzip | 1,093,688 | 1,108,960 | +15,272 |
| All CSS gzip | 116,359 | 116,492 | +133 |
| Settings runtime gzip | 288,422 | 295,774 | +7,352 |
| Settings sections raw | 5,601 | 11,846 | +6,245 |
| Settings sections gzip | 1,418 | 2,906 | +1,488 |
| Download diagnostics gzip | 4,340 | 4,746 | +406 |
| Activity diagnostics gzip | 25,459 | 25,628 | +169 |
| Settings workspaces gzip | 13,122 | 14,116 | +994 |
| Main Settings script gzip | 100,669 | 103,007 | +2,338 |
| Docker hierarchy gzip | 8,466 | 8,613 | +147 |

Moving shared format and import helpers out of the deferred wizard transfers 1,452 raw bytes and 521 gzip bytes to the setup module while removing 1,552 raw bytes and 468 gzip bytes from the wizard. These changes were applied to both individual asset budgets. The 8% ratchet, existing standard timing limits and package ceilings remain unchanged. The .04 aggregate JavaScript total grew to 1,113,091 gzip bytes, within the remaining allowance. The nine optional files still ship in the package. Their savings are in the initial download and execution work.

## December 29 hosted JavaScript size comparison

The [December 18 stable guard](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/50344579553/job/155305926410)
and [December 29 candidate guard](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/52607924399/job/162790657210)
used Node 24.22.3, the same size guard and the same baseline. Both use gzip
level 9 per file. The stable log gives exact aggregate sizes and a passing
result for each individual file. For the three files below, the old ceiling
therefore gives an upper bound on the previous size. Only the minimum
increase supported by that bound is applied to each file.

| JavaScript measurement | Stable bytes | Candidate bytes | Baseline increase | Revised baseline |
| --- | ---: | ---: | ---: | ---: |
| Aggregate raw | 5,111,584 | 5,151,450 | 39,866 | 4,787,763 |
| Aggregate gzip | 1,114,240 | 1,131,446 | 17,206 | 1,050,601 |
| Settings entrypoint gzip | At most 104,501 | 106,203 | 1,702 | 98,462 |
| Docker hierarchy gzip | At most 8,709 | 8,790 | 81 | 8,144 |
| VM entrypoint gzip | At most 39,975 | 40,654 | 679 | 37,692 |

The source change from `bac9f9adf` to `5dd9faac5` includes restore and rule
reviews in Settings, live membership and status handling in Docker, and
save confirmation and autostart verification in VMs. The totals cover the
whole change, including removed code. They do not isolate individual features.

Docker now activates its layout in the page bootstrap. The [hosted runtime
checks](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/52607924399/job/162790657253)
passed with the existing startup limits. The static 8% rule, package limits,
CSS and combined Settings references, runtime thresholds and workflow
selection remain unchanged. The revised static references require fresh
qualification on the final commit.

## December 2 hosted release comparison

The size guards measured stable `b81fc05db880f1b89b74214494842afc3e6f0461`
and candidate `4bc66f576c33e9aff98946a9d53a62b55abada4c` using Node 24.22.3
and per-file gzip level 9. Where stable logs give only a passing
limit, the baseline increase uses the smallest growth that limit supports.
The Settings runtime actions asset matches the blob measured in the November 26
comparison. [Stable guard](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/45745755453/job/139667332210) ·
[Candidate guard](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/46932638681/job/143645584907)

| Metric | Previous stable bytes | Candidate bytes | Baseline increase | New baseline |
| --- | ---: | ---: | ---: | ---: |
| Aggregate JavaScript gzip | 1,079,907 | 1,093,688 | 13,781 | 1,018,123 |
| Support bundle browser gzip | At most 5,584 | 5,630 | 46 | 5,216 |
| Support bundle telemetry | At most 38,581 | 53,385 | 14,804 | 50,527 |
| Support bundle telemetry gzip | At most 7,685 | 11,994 | 4,309 | 11,424 |
| Settings runtime actions | 25,282 | 26,511 | 1,229 | 25,042 |
| Settings runtime actions gzip | 5,488 | 5,825 | 337 | 5,494 |

The three hosted startup reports used Chromium 156.0.8078.4 and three samples
per case. Each measured Docker sample shows two additional requests. The script lists add
`runtime.menu-diagnostics.js` and `docker.runtime.preview-data.js`. The four
failing request references increase by two. Representative cold and warm move
from 116 to 118 and small cold and warm move from 115 to 117.
[Stable startup](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/45745755453/job/139667337823) ·
[Dev startup](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/46925479185) ·
[Candidate startup](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/46932638681/job/143645584833)

The five callback references use the smaller increase from the dev and candidate
medians relative to stable. Both newer runs used the same shipped browser code.
The observations measure net changes across runs and cannot attribute the
callbacks to either script.

| Docker startup case | Stable median | Dev median | Candidate median | Reference change |
| --- | ---: | ---: | ---: | ---: |
| Small cold | 119 | 122 | 124 | 105 → 108 |
| Small warm | 117 | 120 | 121 | 104 → 107 |
| Normal cold | 121 | 125 | 125 | 108 → 112 |
| Normal warm | 119 | 123 | 122 | 106 → 109 |
| RTL warm | 118 | 122 | 121 | 105 → 108 |

The static 8% formula, the startup regression policy, and the absolute startup
ceilings still apply. Timing, script-request, and other reference values retain
their existing settings. The revised baselines require fresh hosted qualification.

## November 26 hosted release comparison

The [previous stable qualification](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/43505744199)
measured `64c3c3396fd6f83e7993f1f2a7bd7f47cd455abe`. The
[first release candidate](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/45739277040)
measured `ad7c4502eb8928bf6dd8d39cc3fab5f05ba6bae0`.
The static guards used Node 24.22.2 and 24.22.3 with per-file gzip level 9.

| Metric | Stable or previously credited observation | Candidate | Previously credited | Additional credit |
| --- | ---: | ---: | ---: | ---: |
| Aggregate JavaScript bytes | 4,815,285 | 5,020,547 | 0 | 205,262 |
| Aggregate JavaScript gzip bytes | 1,022,510 | 1,079,849 | 9,366 | 47,973 |
| Aggregate CSS gzip bytes | 115,424 | 116,313 | 76 | 813 |
| Setup Assistant bytes | 9,244 | 11,297 | 0 | 2,053 |
| Setup Assistant gzip bytes | At most 2,078 | 2,667 | 0 | 589 |
| Settings runtime actions bytes | 24,387 | 25,282 | Included in comparison base | 895 |
| Settings runtime actions gzip bytes | 5,228 | 5,488 | Included in comparison base | 260 |

The [stable size guard](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/43505744199/job/132163014223)
passed at the old Setup Assistant gzip limit of 2,078 bytes. The credit uses the
minimum increase that this upper bound supports. The runtime actions comparison
starts at the already credited [PR #135 guard measurement](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/45430830050/job/138590146813).
The net aggregate changes include new and expanded browser modules for folder
assignment, preference recovery, native Docker actions, runtime previews, and theme
review. This comparison uses aggregate hosted results across different Node patch
versions, so the gzip values represent observed net changes.

The production startup reports used Chromium 156.0.8078.4 and three samples
per case. The Docker startup lists add seven scripts. The eighth request is
consistent with preparing the nonce for guarded order synchronization. The
November 24 references already include two requests and two scripts per measured
Docker case, leaving six requests and five scripts to record per case.
Settings adds four script elements and reports four additional requests and
scripts in each measured case. The new settings controls and script elements
account for 22 of the 23 additional settled DOM nodes. The four affected
small and RTL Settings references include the observed 23-node delta.

| Startup case | Additional cold callback credit | Additional warm callback credit |
| --- | ---: | ---: |
| Representative Docker | 7 | 5 |
| Small Docker | 5 | 5 |
| Normal Docker | 7 | 6 |
| RTL Docker | 7 | 3 |
| Small Settings | 4 | 4 |
| Normal Settings | 5 | 4 |
| RTL Settings | 5 | 4 |

The callback credits subtract the November 24 allowances and reflect cross-run
median changes. Hosted runs can batch observers differently. Timing limits,
absolute startup limits, the relative count policy, and the static 8% rule retain
their existing values. The 2,000-resource references are outside this comparison.
The corrected release candidate needs fresh hosted qualification.

## November 13 aggregate size reconciliation

The previous stable [hosted qualification](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/41115418118)
measured commit `72897703f7deca9949d7b1f2acddfb2baae68bcc`. The first November 13
[candidate qualification](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/43484809117)
measured `4293a421f58db593470c91d4850c8fa97e34c830` and stopped at the static size
ratchet. Both guard logs use the same per-file gzip level 9 calculation.

| Aggregate gzip bytes | Previous hosted stable | Hosted candidate | Net increase | Already credited | Additional credit | Baseline after review |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JavaScript | 1,015,315 | 1,022,056 | 6,741 | 2,919 | 3,822 | 947,003 |
| CSS | 114,807 | 115,424 | 617 | 0 | 617 | 106,925 |

Only the uncredited aggregate gzip increases are added. Raw-byte and per-asset
baselines, combined Settings totals, the 8% growth rule, timing/count policies,
and absolute limits remain unchanged. The logs used Node 24.22.1 and 24.22.2;
these are separate hosted source totals, rather than a controlled same-runtime
immutable-blob experiment or isolated per-feature attribution. No workspace
performance check or full baseline refresh was run for this correction. These
credits do not establish qualification: every corrected candidate must pass
fresh hosted checks.

Startup script accounting also recognizes a link-initiated resource only when
its fetch URL matches an actual script element. This includes consumed script
preloads while excluding unused hints and unrelated styles. Query/version
differences remain significant, duplicate DOM references do not multiply
requests, and distinct resource entries remain counted. Functional readiness,
membership, localization, cache reuse, and error checks remain independent.

## November 13 Docker delivery callback allowances

The previous stable [hosted report](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/41115418118)
and the [.02 candidate report](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/43494738697)
used Chromium 156.0.8078.4, identical scenarios and three samples per case.
The audited source adds the early Docker header stylesheet and a temporary
runtime preload. The reports show one extra final DOM node and request,
unchanged script requests, and generally four extra mutation records.

| Docker case | Previous stable callback median | Candidate median | Net credit | Reference after review |
| --- | ---: | ---: | ---: | ---: |
| Representative cold | 110 | 113 | 3 | 101 |
| Representative warm | 108 | 111 | 3 | 98 |
| Small cold | 110 | 112 | 2 | 98 |
| Small warm | 109 | 110 | 1 | 96 |
| Normal cold | 112 | 114 | 2 | 101 |
| Normal warm | 110 | 112 | 2 | 100 |
| RTL cold | 111 | 114 | 3 | 103 |
| RTL warm | 109 | 111 | 2 | 99 |

All eight measured Docker callback references include the observed net-growth allowances.
The first correction covered only five failing cases. Candidate .04 retained the
same Docker work but recorded RTL warm callback samples of 112/112/110 against
the earlier 111/111/112; node and request totals were identical and mutation
records were unchanged or lower. The three remaining references now receive
only their already observed stable-to-.02 deltas, rather than new allowances
from that later fluctuation. No focused retry was performed because independent
WebKit fixture teardown failures also required correction.
These separate hosted runs are not controlled causal per-feature measurements;
mutation batching and hosted machines vary. Comparing against the qualified
stable release avoids duplicating its existing October credits. Timing and
all other references, percentage/floor policies and absolute limits are retained.
The Settings cold-readiness failure receives no allowance. No workspace
performance measurement or full baseline refresh was used, and a fresh exact
candidate must pass the unchanged gates after correction.

## Earlier measured changes

The October 30 hosted investigation (CI run
[`41111531450`](https://github.com/alexphillips-dev/FolderView-Plus/actions/runs/41111531450),
diagnostic commit `2fc51ca8c74e2d9b1ddab11307056badcbd231eb`) compared immutable
Git blobs at gzip level 9. NeoRaid compatibility (`9236e128` to `827d2e39`)
adds 1,484 JavaScript bytes (405 gzip) and 275 CSS bytes (26 gzip). The reviewed
engine remediation (`827d2e39` to `dd03e0a3`) adds a net 5,395 JavaScript bytes
(2,199 gzip), including the savings from owner consolidation. Later Settings
and theme UI corrections (`dd03e0a3` to `38f548e2`) add 1,746 CSS bytes (420 gzip).
Only these signed additions enter the corresponding aggregate allowances.
Docker hydration and later JavaScript fixes retain existing growth headroom.

The same report measures the Settings health owner's increase of 16,128 bytes
(2,719 gzip) and the main Settings asset's decrease of 21,168 bytes (3,982 gzip).
Their per-file baselines follow these signed ownership changes; the main asset
also removes other duplicate Settings policies, so this is broader than a pure
health transfer. Unrelated file and combined Settings baselines, the 8% rule,
package limits, and absolute runtime ceilings remain unchanged.

The hosted investigation also served identical Docker providers and API
integration bytes either separately or combined in their original execution
order. Three alternating cold/warm pairs measured separate-asset callback costs
of normal cold +1, normal warm +1, RTL cold +1, and RTL warm +2. Only those four
callback references include the measured feature costs. Timing, request,
script-request, DOM-node and mutation-record references, unmeasured cases, and
regression policies are retained. Membership, hierarchy, localization, cache,
and error checks passed in every pair. These diagnostic artifacts establish
attribution; final release qualification still runs against the corrected
candidate. No workspace performance measurement or full baseline refresh was
used for this correction.

The October 27 Aurora and Docker column diagnostics add 17,483 JavaScript bytes
(4,746 gzip at level 9) relative to dev fcb640ea10fb2d0699db029969b1ef96413ae81c.
Aggregate static-size allowances include exactly those signed feature deltas.
The support-bundle telemetry asset includes its 4,052 byte (1,183 gzip) projection
addition; its absolute gzip allowance increases by the same 1,183 bytes. Other
per-asset and CSS baselines, the 8% growth rule, and all runtime and production
timing, request, callback and count limits remain unchanged. Layout geometry and
the existing layout tracker share one diagnostics script, preserving Docker's
script count.

Routine dev runs cap performance inventories at 500 resources. The retained
2,000-resource cases require an explicit large-inventory test request and do not
block dev validation or publication.

FolderView Plus validates browser runtime performance in addition to static asset and package size. The Chromium benchmark uses deterministic fixtures in a separate performance lane. It runs for performance-sensitive changes, scheduled qualification or explicit manual requests, rather than as part of every functional browser pass. No live Unraid host is required.

## Scenario matrix

| Scenario | Folders | Members |
| --- | ---: | ---: |
| Small | 25 | 50 |
| Normal | 100 | 500 |
| Extreme | 250 | 2,000 |

The component fixtures measure navigation-to-native-row visibility, one-shot folder grouping, Settings bootstrap, modern folder editor opening, a normalized 50-event start/stop reconciliation workload, Update-All reconciliation, maximum DOM nodes, MutationObserver callbacks, retained heap after 30 view switches, and Docker bootstrap network requests. These isolated fixtures do not represent full production startup.

## Production startup stage

The same required command also runs `scripts/production_performance_benchmarks.mjs`. This stage serves the shipped Settings markup, Settings foundation/workspace manifest, Docker bootstrap, runtime scripts, styles and localization catalogs through an isolated loopback HTTP server. Plugin startup functions are not replaced with benchmark implementations. Only Unraid host widgets, host hooks and API responses are synthetic; this does not measure PHP execution, server storage, real network latency or Unraid widget rendering.

Both Settings and Docker run the three sizes above, plus an Arabic RTL small workload. Small uses English; normal and extreme use German. Each case has three fresh browser contexts, with a cold navigation followed by a repeat navigation in the same context. Repeat navigation must demonstrate actual browser script-cache reuse. No Playwright request routing disables that cache.

Docker also runs a representative English workload: 23 folders (16 roots and seven children) and 51 uniquely assigned synthetic containers. No private configuration is copied into this fixture. It checks exact member ownership, nesting depth, centered root labels, and expand/collapse without replacing native member nodes. Three cold/warm pairs use the same shipped startup path as the stress cases. Missing startup stages fail validation.

The representative baseline was measured before removing repeated all-folder centering from individual shell insertion. Median cold/warm readiness was 412.9/309.0 ms, folder-row construction 119.6/107.3 ms, and longest main-thread task 180/156 ms. These pre-optimization values remain in the tracked baseline; existing cases and their limits were not relaxed. The focused optimization centers the completed tree once before the visible width commit. Local before/after reports are retained in the benchmark artifact directory during validation.

Final same-machine representative validation (Chromium 153.0.8010.12, three cold/warm pairs, synthetic APIs):

| Metric | Before | After |
| --- | ---: | ---: |
| Cold readiness | 412.9 ms | 353.6 ms |
| Warm readiness | 309.0 ms | 236.3 ms |
| Cold longest task | 180 ms | 129 ms |
| Warm longest task | 156 ms | 95 ms |

The full suite passed all 54 startup samples; the final representative rerun also verifies each child's expected parent. `docker-stages.md` and `report.json` expose the stage measurements. The improvement does not predict a specific server's wall-clock load time, and pauses over 50 ms remain even at the representative size.

Docker support telemetry now starts at bootstrap, before provider preparation and runtime asset loading. It records aggregate durations for `providerPreparation`, `customScripts`, `runtimeAsset` (fetch plus evaluation), `renderDataWait`, `renderPreparation`, `folderRows` (including previews), `folderFinalization`, `folderGrouping`, `postRenderPolish` (initial scheduling only), and `detailHydration` (detail application, excluding network wait). Milestones include runtime entry/load, native rows at grouping entry, grouped folders and hydrated details. No folder/member identifiers are added. The existing bounded collector persists these stages for support export. Milestone times are relative to this earlier collector start, so they must not be directly compared with older bundles that started the collector inside `docker.js`. Browser benchmark readiness remains relative to navigation and is comparable across the optimization.

The starting workload uses the standard performance profile with eager previews and a synthetic legacy Docker API fallback. Adaptive/deferred preview configurations and GraphQL-backed server performance are outside this startup baseline; the existing component and compatibility checks remain separate.

Readiness requires the expected folder count and completed localization; Settings additionally requires successful, non-degraded bootstrap. Measurements cover readiness, long tasks, longest frame gap, DOM size, mutation callbacks/records, resource and script requests, transferred bytes and cached scripts. `settledMs` is the end of the fixed 1,200 ms post-readiness observation window, after Settings hydration; it is not a claim that every background task has become idle. Raw samples remain in the JSON report.

`scripts/production_perf_budgets.json` enforces absolute ceilings and regression allowances against `scripts/production_perf_baseline.json`. Invalid or missing measurements, missing baseline entries, failed requests, unexpected JavaScript errors, unexpected missing translations, skipped production entry points/workspace scripts, incomplete folder rendering and ineffective warm caching fail the stage. Updating a baseline still enforces absolute ceilings. The ceilings are regression safeguards, not acceptable user-experience targets.

The October 22 host-theme adapter adds one external script. Paired English and Arabic Settings fixtures with and without that module measured exactly one additional DOM node, request and script request on both cold and warm navigation. Only those three count baselines for the four small/RTL Settings cases were increased by one; existing timing measurements, count policies, absolute ceilings and all other cases were retained. The aggregate asset baseline separately records the measured feature bytes relative to published dev 2026.10.20.10.

The retained pre-optimization baseline exposes roughly 55–57 seconds of Docker startup and a 37–38-second longest task at the extreme size. After batching initial centering, the full validation run measured roughly 37–38 seconds to readiness and a 23-second longest task. This is still a substantial scaling limitation. That case retains its explicit starting ceilings separate from the smaller cases; they are not responsiveness targets. Each sample has a 120-second watchdog so a blocked renderer cannot hang the suite indefinitely. Further optimization should measure the remaining work before tightening these ceilings.

The initial baseline records two existing Settings console errors (`activityFeedEntries` and `prefsByType` initialization). These exact known issues are reported and bounded; additional errors fail. The Settings performance-label lookup that previously requested the unloaded `editor.actions.standard` key has been corrected to use the shared catalog. Missing translation keys are no longer allowed in any startup case.

Production reports are written to `tmp/fixture-browser-artifacts/production-performance/`. Compare measurements on the same machine/browser without concurrent CPU-heavy validation. Synthetic timings identify scaling and regressions; they are not predictions of a particular Unraid server's load time.

Run or deliberately refresh just this stage with:

```bash
node scripts/production_performance_benchmarks.mjs
node scripts/production_performance_benchmarks.mjs --update-baseline
node scripts/production_performance_benchmarks.mjs --scenario=representative
```

Adding `--update-baseline` to a selected scenario updates only that scenario's cases; it preserves all other baseline measurements. Review and retain the pre-change measurements before any intentional baseline update.

## Regression policy

The component runner performs one warm-up and five fresh-page measurements, then evaluates the median. Every metric must remain below both:

- The absolute ceiling in `scripts/runtime_perf_budgets.json`.
- The tracked median in `scripts/runtime_perf_baseline.json` plus the configured meaningful-regression allowance.

Timing allowances include a general scheduling-noise floor and may define a larger metric-specific floor when the measurement includes browser navigation or first-paint scheduling. In particular, `nativeRowsVisibleMs` keeps a 250 ms allowance because hosted runners can delay initial paint while still completing the full folder grouping faster than the tracked baseline. The absolute scenario ceiling remains enforced, so this avoids infrastructure-only failures without turning off the first-visible-row budget.

Timing comparisons use a percentage allowance and a minimum millisecond noise floor. Counts use a smaller percentage allowance with deterministic count floors. Retained heap uses a separate percentage and byte floor. This ignores inconsequential timer noise while still catching substantial runtime, DOM, observer, memory, or request growth.

Reports are written to `tmp/fixture-browser-artifacts/runtime-performance/` as JSON and Markdown and retained by the separate performance job's artifact upload.

Settings readiness is timestamped at successful non-degraded bootstrap and
localization initialization, once the expected folder rows exist. Localization's
existing `readyAt` timestamp marks its initialization flag; the later translated
DOM event can arrive after expensive hydration and must not change that timestamp.
Playwright still
checks those conditions independently before accepting the sample. Later polling
or deferred hydration cannot inflate that earlier transition timestamp. Other
metrics and their budgets remain enforced; the post-readiness observation window
still measures long tasks, mutations, requests and complete rendering.

## Local use

Run the enforced benchmark:

```bash
npm run test:runtime-performance
```

When an intentional optimization or fixture change establishes a new expected result, regenerate the baseline and review the diff before committing it:

```bash
node scripts/runtime_performance_benchmarks.mjs --update-baseline
node scripts/runtime_performance_benchmarks.mjs
```

Do not refresh the baseline merely to make a regression pass. The JSON report identifies the scenario, metric, median, absolute ceiling, baseline, and effective limit that failed.

CI selects production startup surfaces from the changed runtime modules. Shared
modules select both Settings and Docker; page-specific modules select their
affected startup surface. VM/Dashboard changes still run component benchmarks
and functional fixtures, since production startup fixtures currently cover
Settings and Docker only. Scheduled and explicit benchmark requests run both.

For a focused local startup measurement, set `FVPLUS_PRODUCTION_PERF_SURFACES`
to `settings` or `docker`. `settings,docker` selects both; `none` omits production
startup samples while the standard performance command still runs component
benchmarks. Unknown values fail. Reports list skipped surfaces, and partial
baseline updates preserve unmeasured cases; review every baseline change.

The general theme integration uses one shared integration module ahead of the
existing host-palette facade on Settings, Docker, VMs, Dashboard, and the folder
editor. Native sampling, contrast checks, diagnostic projection and document
subscriptions share that implementation; existing API aliases remain available.
Theme-only Settings reflow skips secondary data-workspace rebuilding, and the
Themes summary defers rendering until its tab or all-Advanced search is active.

Relative to published dev 2026.10.22.05 (`47385864df6f72f4d5fc59f0092604ad1b14e50f`),
this feature adds 21,728 JavaScript bytes (5,949 gzip) and 5,896 CSS bytes
(833 gzip), measured at compression level 9. Only those signed feature deltas
are recorded in aggregate static-size allowances. Existing per-asset baselines,
line budgets, the 8% growth policy, and startup timing, count and callback
limits remain unchanged.

The historical startup timing reference predates the current published source.
During this change, both the published source and candidate exceeded some
historical Settings and representative Docker timings on Chromium 156.
Qualification therefore records historical failures separately and also compares
the candidate with a local remeasurement of the published Settings and
representative Docker source using the same fixture, browser, sample count and
existing budget policy. Larger Docker cases retain their committed references.
This paired measurement does not replace or reset the committed timing baseline.


The October 26 rules and membership extraction adds a measured net 6,353 JavaScript
bytes (3,294 gzip at level 9) relative to dev 5c8167caceb5d596f9fdd5f418a05ac7ae495107.
The aggregate JavaScript baselines include exactly that feature delta. Per-asset
baselines, CSS baselines, absolute ceilings, and the 8% growth policy are retained.
The new core compiles each predicate once per snapshot; contract tests count
constructions across multiple folders and resources.


The shared rules module also adds one external script to each measured Settings
and Docker startup. Only request and script-request count baselines increase by
one for cold and warm cases. Three controlled RTL cold pairs measured 110/110/109 observer callbacks with
that separate script versus 106/106/106 with identical engine code combined into
the preceding script. Only that case's callback baseline includes the measured
median delta of four. Timing, DOM-node, mutation-record, absolute ceilings and
regression policies are retained.


Routine component and production benchmark commands cap inventories at 500
resources. The retained 2,000-resource scenario is excluded and recorded in JSON
reports, so it does not block routine dev validation or publication.
FVPLUS_PERF_MAX_RESOURCES can lower the cap; zero includes all retained scenarios
only for an explicitly requested large-inventory investigation. Partial baseline
updates preserve measurements for excluded scenarios.
