<?php
$action = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' ? ($_POST['action'] ?? 'apply') : 'preview';
if (in_array($action, ['validate_predicate', 'preview_order', 'preview'], true)) define('FVPLUS_READ_ONLY_REQUEST', true);
if ($action === 'validate_predicate') define('FVPLUS_CONFIG_ONLY_BOOTSTRAP', true);
require_once('/usr/local/emhttp/plugins/folderview.plus/server/lib.php');

fvplus_json_try(function () use ($action): array {
    if ((fvplus_security_current_contract()['action'] ?? '') !== $action) throw new FVPlusApiContractException('Unsupported endpoint action.', 400);
    if ($action === 'validate_predicate' || $action === 'preview_order') {
        fvplus_require_trusted_request_context();
        return $action === 'validate_predicate' ? ['valid' => fvplusValidateRulePredicateRequest($_POST)]
            : fvplusRuleOrderRequest(ensureType((string)($_POST['type'] ?? '')), $_POST);
    }
    if ($action === 'preview') return ['preview' => fvplusBuildRulePreview(ensureType((string)($_GET['type'] ?? '')))];
    requireMutationRequestGuard();
    $type = ensureType((string)($_POST['type'] ?? ''));
    if ($action === 'save_order') return fvplusRuleOrderRequest($type, $_POST);
    return ['result' => fvplusApplyRulePreview($type, (string)($_POST['expectedDigest'] ?? ''))];
});
