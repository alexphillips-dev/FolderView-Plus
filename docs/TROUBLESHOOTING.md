# Troubleshooting

Use this when the root README quick fixes are not enough.

## Quick finder on Docker or VMs

After upgrading, confirm the installed version and hard-refresh the webGUI. Click the magnifying glass to the left of Basic/Advanced or press Ctrl+K (Command+K on macOS). An empty query intentionally shows no results; type a name or folder path and check the active All/Folders/member filter. Only the current tab's Docker or VM inventory is searched, and at most 40 matches are displayed, so refine broad queries.

The keyboard shortcut preserves an open dialog's focus and does not interrupt text composition. Stopped containers cannot use WebUI or console shortcuts; logs depend on Unraid's terminal handler. A folder suppressed by visibility settings can still offer editing when its rendered row is unavailable. For a persistent problem, record the tab, browser, theme, viewport, and reproduction sequence, capture current page diagnostics, and use a privacy-reviewed screenshot plus a sanitized support bundle. Clear identifying query text before sharing the screenshot.

## Common Issues

### Persistent Installation Warnings

Record the exact warning text and whether it appears in **Apps**, **Plugins**, **Fix Common Problems**, or **FolderView Plus**. Include the installed version and update channel. A green FolderView Plus health summary only covers the plugin checks shown there; it does not prove that an external application's warning is resolved.

For a warning about an unknown plugin or an installation source, compare the installed manifest URL in `bundleMeta.buildIdentity.manifestUrl` with the [CA template](https://raw.githubusercontent.com/alexphillips-dev/unraid-ca-templates/main/folderview.plus.xml). The CA listing uses `main`; directed test installations use `dev`. A channel difference is evidence to investigate, not proof that every warning is harmless.

If you want to return to the CA-listed stable channel, follow [Move from a manual or dev install to Community Applications](INSTALLATION_AND_UPGRADES.md#move-from-a-manual-or-dev-install-to-community-applications). Do not uninstall or modify installed version files just to clear a warning. After the verified change, refresh Apps and rerun the original warning check. If the warning persists, share its exact text, location, and a new sanitized support bundle; do not assume that refreshing plugin health has dismissed it.

### Backup Download Fails with HTTP 200 and `[object Blob]`

This error occurs when the browser treats the JSON backup attachment as a JSON API response instead of a downloadable file. It can affect desktop and mobile browsers. Stable `2026.10.02.01` includes the repair first tested in dev `2026.09.18.01`. Update to the latest stable release, then hard-refresh before retrying **Recovery > Download** for a Docker or VM snapshot.

Verify that a file was actually saved and contains the expected backup JSON. A successful server response or a dispatched browser download alone cannot confirm that the file reached your device. If downloading still fails, include the error text, browser, and a sanitized support bundle; do not restore or delete the snapshot as a download workaround.

### Some Folders Could Not Be Displayed

If an individual folder fails while rendering, FolderView Plus restores its native container or VM rows and continues displaying healthy folders. On the Dashboard, healthy child folders can appear at the top level when their parent cannot be displayed.

Use **Review folder** in the warning to open the affected folder's settings, then reload the page. Saved folder configuration and expansion preferences are retained. If the warning returns, export a sanitized support bundle from **Settings > FolderView Plus > Diagnostics** and describe which page and action triggered it.

### Settings Page Is Blank

FolderView Plus keeps a small startup shell active until its required Settings modules and saved state are ready. If startup fails, the shell stops and a critical error card identifies the failed phase and provides a stable reference code.

1. Select `Try loading again` once when it is available. The retry resumes at the failed module rather than loading the completed module queue again.
2. If retry is unavailable or fails, select `Reload page` once.
3. Use `Copy support code` or `Download startup report` before reinstalling. Both outputs are sanitized by default and retain the module timeline, request outcomes, last completed step, and recovery result.
4. If the card does not appear and the page stays on the loading shell, refresh once with `Ctrl+F5` and reopen `Settings -> FolderView Plus`.

Do not repeatedly retry or reload. Startup recovery is deliberately bounded so stale scripts, observers, and requests cannot accumulate.

### Runtime Banner On Docker Or VMs

Use `Copy support code` or `Download startup report`. The same incident format is used for Settings, Docker, VMs, Dashboard plugin content, and the Folder Editor, while each page keeps its appropriate visual presentation. Technical details preserve the diagnostic error code, phase, category, modules, requests, and recovery history.

### Folder Editor Opens Blank

Use the Folder Editor startup controls shown above the editor. Its module loader records each file as loading, loaded, failed, or timed out and supports one bounded retry. The copied or downloaded startup report uses the same sanitized incident contract as the other plugin pages.

### Safe-Mode Banner

FolderView Plus auto-detects conflicting legacy Folder View runtimes.

1. Keep FolderView Plus installed.
2. Remove only the conflicting runtime plugin.
3. Refresh the Unraid UI after plugin changes.

### Compose Manager Is Installed

FolderView Plus isolates its Docker runtime to avoid the old shared-page symbol collision. If the Docker page still shows a runtime banner, copy diagnostics from the banner instead of guessing which plugin failed.

### Updates Do Not Appear Immediately

1. Run `Plugins -> Check for Updates`.
2. Compare the installed version with the selected `main` or `dev` manifest.
3. If Unraid reports `not reinstalling same version`, no newer version is published on that selected branch.
4. If a maintainer asks you to test a specific commit, install once from its commit URL, then return to normal `main` or `dev` tracking.

```text
https://raw.githubusercontent.com/alexphillips-dev/FolderView-Plus/<commit>/folderview.plus.plg
```

Do not edit `/boot/config/plugins/folderview.plus/version` to force an update. See [Installation and Upgrades](INSTALLATION_AND_UPGRADES.md#not-reinstalling-same-version).

### Reverse Proxy Actions Say `Blocked by request guard`

If pages load through SWAG or another TLS-terminating reverse proxy but create,
save, backup, restore, or other protected actions return HTTP 403, first test
the same action through the normal Unraid address. If direct access works, keep
the request guard enabled and verify the proxy authority headers.

For SWAG, include its standard proxy configuration in the Unraid location:

```nginx
include /config/nginx/proxy.conf;
proxy_pass http://<unraid-address>:<unraid-port>;
```

The resulting request must provide one value for each of these headers:

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-Host  $host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Port  $server_port;
```

Do not add `X-FV-Request` in the proxy, remove `Origin` or `Referer`, or disable
the FolderView Plus guard. The plugin request client supplies its own request
marker. FolderView Plus rejects partial, repeated, malformed, or conflicting
forwarded values, including a forwarded hostname that differs from `Host`.

After changing SWAG, reload its Nginx configuration, hard-refresh the Unraid
page, and retry one protected action. If it still fails, export a sanitized
support bundle through the failing proxy URL. The
`system.requestSecurity` section reports privacy-safe origin and forwarded
authority reason codes without recording the hostname, IP address, or raw
header values. See [Request security and abuse controls](security/REQUEST_SECURITY.md#reverse-proxies).

### Save fails with a request support code

Protected changes now distinguish page security setup, nonce preparation, and the final save request. When a known security check fails, the dialog gives a recovery step and a code such as `FVPLUS/nonce/origin-mismatch` or `FVPLUS/request/csrf-invalid`.

- For missing or expired page security information, refresh the webGUI and retry the change.
- For an Unraid session security failure, refresh and sign in again if prompted.
- For an origin or referer mismatch, compare direct Unraid access with the proxy path and check the headers described above.
- For unavailable security state, inspect the plugin logs and export a sanitized support bundle.

Do not repeatedly submit an uncertain change: check whether it already applied before retrying. Request guards remain enabled, and failed mutations are not automatically retried. The browser keeps up to 20 sanitized failures for 24 hours in the current tab session, including navigation to Diagnostics. Support bundles include the request phase, endpoint name, HTTP status, source, and reason code in the browser client-storage diagnostics; submitted values, raw responses, addresses, and credentials are excluded. Storage restrictions can prevent history from surviving navigation, but do not block saving.

### Import Fails Validation

Make sure Docker exports are imported into Docker and VM exports into VMs. Re-export with the latest plugin version if the file came from older tooling.

Use Preview only and inspect the changed-folder list. Higher schema versions, type mismatches, malformed folder records, and ambiguous hierarchy collisions are rejected instead of being applied partially. Legacy formats and behavior modes are explained in [Migration Guide](MIGRATION_GUIDE.md).

### Built-In Or Third-Party Icons Are Missing

The large third-party icon library is a separately versioned asset pack. A normal install downloads its archive to the flash device, verifies it, extracts a RAM cache, and activates the normal runtime link.

1. Open `Settings -> FolderView Plus -> Advanced -> Diagnostics`.
2. Check the Custom Icons and build/package details for icon-pack version, readiness, and link state.
3. Confirm `/boot/config/plugins/folderview.plus/folderview.plus-icons-<version>.txz` exists.
4. Reinstall the current plugin manifest so the activation helper verifies and rebuilds the runtime cache.
5. Hard-refresh the browser after a successful activation.

Do not manually replace the runtime symlink with copied icon files. If activation still fails, export a sanitized support bundle and include the complete plugin installation output. See [Installation and Upgrades](INSTALLATION_AND_UPGRADES.md#versioned-icon-asset-pack).

User-uploaded icons are separate from the asset pack. Their persistent source is beneath `/boot/config/plugins/folderview.plus/images/custom`; if that directory was absent from a USB backup, reinstalling the built-in asset pack cannot restore those uploads.

### Collapsed Folders Are Blank

1. Expand the folder and verify its native members still exist.
2. Open the modern folder editor and check the Preview tab.
3. Confirm at least one included member has `Show in preview` enabled.
4. If child folders should appear, confirm child-folder previews and the intended depth are enabled.
5. Switch the performance profile to Adaptive or Standard temporarily and refresh.

Standard, Adaptive, and Maximum must preserve configured preview content. If only expanded rows appear, copy runtime diagnostics and attach a sanitized support bundle before changing the folder membership.

### A Preview Container Menu Does Not Open

Confirm the folder uses the Default preview context, then test the icon and status in both the first visible preview row and the affected later row. The icon and status open the native menu with a click. Focus the menu trigger and use Enter or Space to open it from the keyboard. An editable container name opens the native container editor with a click or Enter; a name without a native Edit action stays non-editable. If the failure depends on Preview Rows `2`, `3`, `4`, or `Unlimited`, leave that setting unchanged while exporting the support bundle.

The sanitized bundle retains a privacy-safe `uiTelemetry.dockerDiagnostics.previewContextBridge` summary across navigation to Settings. It records row-mode and numeric row-index buckets, eligible and bound bridge counts, post-layout handler-integrity results, dispatch attempts and outcomes, mouse or keyboard input, and icon/name/status/card trigger categories. It never records folder names, container names, IDs, selectors, URLs, or click coordinates.

### Native Rows Briefly Appear Before Folders

This is expected during initial Docker or VM bootstrap. FolderView Plus lets Unraid render its native rows first, then performs one uninterrupted folder conversion. The page should not remain half grouped or paint folder rows one at a time.

If the page remains in Host list, confirm the selected View mode is FolderView. If the layout repeatedly changes between native and grouped views, capture runtime diagnostics because a host refresh or third-party page mutation may be retriggering bootstrap.

### Folder Rows Refresh Repeatedly

Start, stop, pause, resume, and update operations should reconcile only affected runtime rows. During Update All, bounded follow-up checks can continue until Unraid reports settled state, but they must stop afterward.

If rows keep refreshing indefinitely:

1. Wait for every native update dialog or notification to finish.
2. Record whether the operation was a single lifecycle action, folder action, or Update All.
3. Copy Docker runtime diagnostics before refreshing.
4. Export a sanitized support bundle.
5. Refresh once to stop the stale browser session and include the approximate duration in the report.

Docker diagnostics retain the current session and the five most recent completed sessions. Each summary records only timestamps, duration, exit reason, reload/render/request counts, reload cadence, native-busy passes, and whether folders returned. Full reloads are assigned one privacy-safe source category: initial bootstrap, a manual plugin refresh, a plugin configuration revision, plugin action follow-up, Unraid's native busy poll, a host dialog callback, or an unknown host caller.

The automatic `FVPLUS-DKR-REFRESH-001` verdict is `suspected` after at least three unattended full reloads within 60 seconds and `confirmed` after at least six within 90 seconds. Manual refreshes and host-dialog callbacks do not count toward that verdict. A native busy loop is reported separately with its first/last observation, pass count, duration, cleared state, and folder-restoration outcome.

### Host List Or View Switching Looks Wrong

Host list should restore one copy of every native Unraid Docker row. FolderView should then rebuild one copy of every saved folder row. If rows duplicate, disappear, or a selection appears to do nothing:

1. Select `Reset view` to clear temporary toolbar filters.
2. Select Host list and confirm the native row count.
3. Select FolderView once and wait for conversion to complete.
4. Copy runtime diagnostics if duplicates remain.

Do not repeatedly switch views while an Update All operation is still reconciling.

### Dashboard Cards Or Names Are Clipped

Dashboard layout problems must be captured on the affected Dashboard because a support bundle exported later from Settings cannot reconstruct the earlier viewport or rendered card geometry.

1. Open Dashboard in the browser and device where the problem occurs.
2. Expand the affected Docker or VM folder and reproduce the clipping.
3. Open the widget's `View options` menu and select `Capture layout diagnostics`. The menu closes and the widget shows `Layout diagnostics captured`. If a warning says the capture could not be saved, allow browser storage for the Unraid site and retry. You can dismiss the notice without deleting the capture.
4. If orientation or browser zoom changes the result, capture once in each failing state. The bounded history keeps the distinct layouts.
5. Return to `Settings -> FolderView Plus -> Advanced -> Diagnostics`.
6. Confirm the support-bundle preview shows a fresh Docker or VM Dashboard capture, then export a sanitized bundle.

The capture records viewport, touch capability, orientation, browser scale, widget/card widths, expected/applied/rendered grid columns, overflow counts, and a layout verdict. It also includes folder-header and native-tile heights, row spacing, expanded-preview heights, and before/after movement of the expanded header and its row peers. A resize or layout change makes that movement comparison unavailable rather than reporting an expansion fault. It distinguishes deliberate ellipsis from unexpected clipping. A capture older than 30 minutes, made on another plugin version, or made in a different viewport/input class is identified in the preview instead of being presented as current evidence.

### Settings Rows, Bulk Assignment, Or Snapshot Comparison Looks Wrong

Reproduce the problem in the affected browser before exporting a sanitized support bundle through **Advanced > Diagnostics**. Include a screenshot and describe the action, selected filters, and whether navigation or a refresh changes the result.

The bundle includes a short recent UI history for Docker and VMs:

- Settings records total and displayed folder counts, runtime readiness, and counts hidden by search, collapsed parents, empty-folder filtering, quick filters, status, updates, or health. Each hidden folder is counted under the first filter that excludes it. Populated ancestor folders retained by the empty-folder filter are counted separately. Rendered root measurements and the workspace active during export help identify hidden or clipped content.
- Bulk assignment records available, displayed, selected, hidden-selected, and planned-change counts, confirmation/application state, and aggregate outcomes. Selected items hidden by a filter remain included in the diagnostic counts.
- Snapshot comparison records snapshot versus current-state target kinds, preference inclusion, folder and preference difference totals, elapsed time, cancellation, discarded responses, and dialog/button size and clipping measurements. Late responses do not replace a newer comparison's result.

These histories keep at most three distinct records per feature and managed type for 30 minutes. Expired records are excluded, and captures from another plugin version are marked. A restricted browser can prevent history from surviving navigation; diagnostics do not prevent normal operations when storage is unavailable. Bundle browser metadata contains only a normalized browser family and its reported numeric version, which can differ from a browser's full beta/build label.

New UI records contain counts, fixed state labels, and measurements. They omit folder/member names, identifiers, snapshot filenames, search text, paths, URLs, and raw user-agent strings in both sanitized and full exports. Screenshots remain useful because aggregate measurements cannot reconstruct the exact appearance.

### Privacy Choice Is Not Applied

An individual mask only takes effect while Privacy is enabled. Verify both the main Privacy toggle and the specific option.

- `Mask LAN IPs` controls only the IP portion of Docker `LAN IP:PORT`.
- `Mask ports` controls the port portion independently.
- Names and icons in collapsed previews use the same saved name/icon mask.

Toggle the affected option once, refresh, and confirm the main Privacy state persisted. If it still fails, report the exact surface and field without publishing the unmasked value. See [Privacy Guide](PRIVACY.md).

### Settings Or Runtime Is Slow

Use Adaptive for normal installations and Maximum for very large libraries or constrained browsers. Diagnostics distinguishes repeated warm performance overruns from isolated cold loads. A single cold-load observation is informational; repeated warm overruns can request follow-up.

Disable custom CSS and JavaScript overrides temporarily and retest. Include folder/member counts and the performance diagnostic card in a support report. The project benchmark contract is documented in [Runtime Performance Budgets](runtime-performance-budgets.md).

## Support Bundles

Open `Settings -> FolderView Plus -> Advanced -> Diagnostics`, then review the support bundle preview before export.

Use the sanitized export by default. It omits or hashes names, paths, URLs, IPs, and user-agent values and records what was redacted in the v3 `redactionManifest`.

Start with `incidentSummary` for build identity, health counts, and the latest server operation. The `incidentTimeline` shows up to 60 recent actions and observations, with counts for retained and omitted events. Matching correlation IDs connect a request, its server outcome, and a browser confirmation when those records share a trace. `captureStatus` records the capture time and identifies pending, empty, unavailable, stale, or truncated evidence. A browser privacy check can omit unverified browser evidence while preserving the server capture.

The detailed sections include loaded asset versions, recent plugin actions, and browser-side JS error snapshots. Sanitized API log evidence keeps timestamps and redacted correlation IDs. Sanitized exports limit the detailed browser request history to 30 entries and each Docker trace to 24 entries, with omitted counts recorded alongside the captures.

Docker support evidence includes recent session summaries, reload-source counts, the refresh-loop verdict, native busy-cycle recovery, and aggregate API identity mismatches. API mismatches record counts and first/last timestamps only. They never include container names or IDs, and they state the `native-structure-authoritative` policy and that an API mismatch did not request a host reload.

The Docker autostart section reports the current native file state as `ready`, `empty`, `missing`, or `unreadable`, with a count of distinct entries when available. Its history status distinguishes an empty history from an unavailable history. It includes up to 20 recent FolderView Plus toggle, stale-entry cleanup, and order-sync outcomes. These records survive browser navigation and include timestamps, operation and outcome labels, and aggregate counts. An affected count reflects changed switches for a toggle, removed entries for a cleanup, and known entries that moved or changed for an order sync. Unknown counts are `null`. A `transaction-write-verified` outcome records a verified native write that could still be rolled back by its parent transaction. A change made directly in Unraid may appear in the current state without a corresponding FolderView Plus operation.

Docker preview-context evidence adds bounded bridge-binding, row-finalization, handler-integrity, and dispatch counters. Row modes distinguish `1`, `2`, `3`, `4`, and `Unlimited`; row positions are numeric buckets, and the most recent event contains only an outcome, bounded failure reason, trigger category, input method, row mode, row index, and timestamp.

To compare two systems without exposing their identities, export sanitized bundles from both and run:

```bash
npm run compare:support-bundles -- first-bundle.json second-bundle.json
```

The comparator accepts sanitized v2 and v3 downloads, including mixed-version pairs. It reports allowlisted versions, counts, health states, rendering geometry, modes, and other bounded troubleshooting fields. It reports autostart state changes even when the entry count stays the same.

It also includes bounded Dashboard visual-layout snapshots. Its troubleshooting-domain summary keeps layout/rendering evidence separate from configuration, runtime/request, storage, icon, theme, localization, and update findings.

Runtime privacy masking and support-bundle sanitization are separate systems. Enabling Privacy does not sanitize a configuration export, and disabling Privacy does not make a sanitized support bundle raw. See [Privacy Guide](PRIVACY.md).

## Defaults, previews, ordering, and icon uploads

- Open **Edit folder defaults** under Docker or VMs in Settings to change the profile inherited by new folders. Existing folders retain their settings unless **Apply to all** is explicitly selected.
- For an advanced Docker popup on hover, set **Preview Context -> Advanced** and **Activation mode -> Hover**. **Show preview only on hover** is a separate visibility setting. Mouse hover remains available on touchscreen computers with a fine pointer; touch-only devices use click/tap.
- To gray only stopped Docker member icons, choose **Preview status -> Grayscale stopped icons** and leave **Preview icon grayscale** off. Both **Icon and label** and **Only icon (clean)** previews support status-based grayscale.
- Mixed Docker folder/container positions should survive refresh. Folder sorting changes folders within their saved slots; new folders initially appear at the top until positioned. FolderView3 migration does not import unassigned native-item positions.
- Classic, Fullwidth, Inset, and Embossed arrange collapsed Dashboard folders and ungrouped items across the widget, wrapping onto additional rows. Expanded folders span the row with responsive member columns. Accordion retains stacked headers and uses responsive member columns. Compact Matrix stacks cards independently in up to three columns, avoiding shared row-height gaps. Nested folders stay inside their parent panel; Legacy retains its existing presentation. Hard-refresh after updating, and check both wide and narrow widgets: columns follow the widget width. Capture layout diagnostics on the affected page before exporting a sanitized bundle.
- Custom icons use form-encoded uploads with a 16 MB file cap, avoiding multipart compatibility failures. Larger files are transferred in individually authorized parts below PHP's default POST limit; the icon is validated and saved only after the final part. Failed or timed-out requests are not automatically replayed. Abandoned partial uploads expire after five minutes and are removed on the next chunked upload. Deleting an unused selected icon returns all editor previews to the default icon; hard-refresh after updating if old browser assets still show the deleted icon. If an upload fails, record the exact error and HTTP response status for `upload_custom_icon.php`, and export a sanitized bundle. Do not include cookies or authentication headers.

## Paths

- Config root: `/boot/config/plugins/folderview.plus`
- Custom CSS: `/boot/config/plugins/folderview.plus/styles`
- Custom JS: `/boot/config/plugins/folderview.plus/scripts`
- Third-party icons: `/usr/local/emhttp/plugins/folderview.plus/images/third-party-icons`
- User-uploaded icons: `/usr/local/emhttp/plugins/folderview.plus/images/custom`

The `/usr/local` paths are active runtime locations. Persistent user configuration, custom icons, overrides, and plugin-local backups live beneath `/boot/config/plugins/folderview.plus`. Uninstalling the plugin deletes that persistent root, so export important configuration first.

## Legacy CSS/JS Overrides

FolderView Plus keeps legacy override directory support so older custom tweaks can continue working.

Supported legacy override roots:

- `/boot/config/plugins/folder.view/styles`
- `/boot/config/plugins/folder.view2/styles`
- `/boot/config/plugins/folder.view3/styles`
- `/boot/config/plugins/folder.view/scripts`
- `/boot/config/plugins/folder.view2/scripts`
- `/boot/config/plugins/folder.view3/scripts`

File naming rules:

- Docker page overrides: `*.docker.css` and `*.docker.js`
- VM page overrides: `*.vm.css` and `*.vm.js`
- Dashboard overrides: `*.dashboard.css` and `*.dashboard.js`
- Disable any override file by appending `.disabled`

Recommended migration path:

1. Copy legacy overrides into `/boot/config/plugins/folderview.plus/styles` and `/boot/config/plugins/folderview.plus/scripts`.
2. Keep the same filenames where possible.
3. Hard-refresh the browser after saving (`Ctrl+F5`).

Stable selector and migration policy: [SUPPORT_POLICY.md](SUPPORT_POLICY.md)
