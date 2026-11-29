# API endpoint contract

`server/api-endpoints.json` is the canonical registry for every public FolderView Plus PHP endpoint. Each effective endpoint or action contract declares its allowed methods, read-only or mutation classification, mutation-guard requirement, accepted request content types, maximum request size, required parameters, response representation and content types, and audit category.

The shared `lib.api-contract.php` runtime resolves the current endpoint and action before the handler runs. `fvplus_json_try()` performs this automatically for standard JSON endpoints. Legacy text, streaming, and binary endpoints call the same enforcer explicitly. Mutation contracts are routed through `requireMutationRequestGuard()`, so adding an endpoint to the registry without adding a one-off guard inside that endpoint cannot bypass the common protection.

`scripts/api_contract_guard.mjs` consumes the same registry in CI and during release/install checks. It fails when:

- a public endpoint is absent from the registry or a stale registry entry has no file;
- a contract is incomplete or internally inconsistent;
- a mutation does not request the shared mutation guard;
- an endpoint does not load and invoke the shared contract runtime; or
- a declared JSON response has no JSON response implementation.

When adding an endpoint or action, update the registry first, use `fvplus_json_try()` where possible, add endpoint-specific behavioral tests, and run `bash scripts/api_contract_guard.sh`.

## Support bundle export

`diagnostics.php?action=support_bundle` returns the v3 bundle. The `support_bundle_preview` action returns the same version with pending capture statuses and avoids host discovery. The `report` action has its own schema version. The published [v3 JSON schema](../src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/schemas/support-bundle-v3.schema.json) defines the envelope, timeline, capture status, and autostart records.

Settings sends `X-FV-Support-Bundle-Client: 3` automatically. A sanitized export carrying the webGUI trace header requires this client marker and returns HTTP 409 with a refresh instruction if the Settings tab is stale. Direct requests without the webGUI trace header receive the server-only v3 bundle.

## Settings folder runtime actions

`bulk_folder_action.php` accepts `items` as a JSON list of reviewed targets. Each target contains the exact inventory `name` and the `identity` from the review, which is a full Docker container ID or a VM UUID. The server checks review membership, eligibility, and identities as a set before issuing any commands, then rechecks each native target immediately before dispatch. An older open Settings page must reload to submit the identity-bound request.

Settings uses uncached inventory for confirmation and verification. Verification confirms the observed state for the reviewed identity. Ordinary Settings hydration continues to reuse the runtime cache.

## Docker runtime autostart

`docker_start_order.php` accepts `action=runtime_autostart` with `scope=folder` or `scope=container`, the source `folderId`, and `enabled=1` or `enabled=0`. The `targets` JSON list contains each reviewed container's exact `name`, full Docker `id`, and current `autostart` boolean. A folder request covers all direct members eligible for Unraid Docker Manager autostart. A container request covers one eligible direct member.

The server checks current folder membership, inventory identities, and native autostart state before applying the change. The response reports the confirmed `enabled` value and `changedCount`. The Docker page then reloads native switches and wait fields.

Routine startup-order synchronization preserves records that are absent from Docker inventory. The guarded `review_autostart_cleanup` action returns the absent names and a review token bound to the current native file and candidate list. After operator confirmation, `cleanup_autostart` checks the token against a fresh review under the write lock before removing only the reviewed records. Cleanup requires a verified, nonempty Docker inventory.
