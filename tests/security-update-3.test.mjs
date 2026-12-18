import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(process.cwd());
const pluginRoot = path.join(root, 'src/folderview.plus/usr/local/emhttp/plugins/folderview.plus');
const libPath = path.join(pluginRoot, 'server/lib.php');
const generatorPath = path.join(root, 'scripts/generate_runtime_integrity_manifest.mjs');
const phpString = (value) => `'${String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

function runPhp(source, env = {}) {
    const result = spawnSync('php', ['-r', source], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, ...env }
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
}

test('mutation nonces are target-bound, single-use, and backed by transaction replay rejection', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-security-nonce-'));
    try {
        const statePath = path.join(temp, 'security-state.json');
        const configDir = path.join(temp, 'config');
        const result = runPhp(`
            require_once(${phpString(libPath)});
            $first=fvplus_issue_mutation_nonce('create.php', '');
            $second=fvplus_issue_mutation_nonce('create.php', '');
            $mismatch=fvplus_issue_mutation_nonce('delete.php', '');
            $results=[];
            fvplus_security_with_state_lock(function(array &$state) use ($first) {
                fvplus_security_consume_nonce($state, $first['nonce'], 'create.php', '', time());
                fvplus_security_consume_transaction($state, 'tx-security-one', 'create.php', '', time());
            });
            try {
                fvplus_security_with_state_lock(function(array &$state) use ($first) {
                    fvplus_security_consume_nonce($state, $first['nonce'], 'create.php', '', time());
                });
                $results['nonceReplay']='accepted';
            } catch (FVPlusSecurityRequestException $error) {
                $results['nonceReplay']=$error->getCode();
            }
            try {
                fvplus_security_with_state_lock(function(array &$state) use ($mismatch) {
                    fvplus_security_consume_nonce($state, $mismatch['nonce'], 'create.php', '', time());
                });
                $results['targetMismatch']='accepted';
            } catch (FVPlusSecurityRequestException $error) {
                $results['targetMismatch']=$error->getCode();
            }
            try {
                fvplus_security_with_state_lock(function(array &$state) use ($second) {
                    fvplus_security_consume_nonce($state, $second['nonce'], 'create.php', '', time());
                    fvplus_security_consume_transaction($state, 'tx-security-one', 'create.php', '', time());
                });
                $results['transactionReplay']='accepted';
            } catch (FVPlusSecurityRequestException $error) {
                $results['transactionReplay']=$error->getCode();
            }
            try {
                fvplus_security_declared_target_contract('../delete.php', '');
                $results['pathTraversal']='accepted';
            } catch (FVPlusSecurityRequestException $error) {
                $results['pathTraversal']=$error->getCode();
            }
            echo json_encode($results);
        `, {
            FVPLUS_TEST_CONFIG_DIR: configDir,
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'),
            FVPLUS_TEST_SECURITY_STATE_PATH: statePath
        });
        assert.deepEqual(result, {
            nonceReplay: 409,
            targetMismatch: 409,
            transactionReplay: 409,
            pathTraversal: 400
        });
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('mutation rate buckets fail closed with HTTP 429 semantics', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-security-rate-'));
    try {
        const result = runPhp(`
            require_once(${phpString(libPath)});
            $contract=['auditCategory'=>'test.rate','rateLimit'=>['windowSeconds'=>60,'maxRequests'=>2]];
            $code=0;
            fvplus_security_with_state_lock(function(array &$state) use ($contract) {
                fvplus_security_enforce_rate_limit($state, $contract, time());
                fvplus_security_enforce_rate_limit($state, $contract, time());
            });
            try {
                fvplus_security_with_state_lock(function(array &$state) use ($contract) {
                    fvplus_security_enforce_rate_limit($state, $contract, time());
                });
            } catch (FVPlusSecurityRequestException $error) {
                $code=$error->getCode();
            }
            echo json_encode(['code'=>$code]);
        `, {
            FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'config'),
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'),
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json')
        });
        assert.equal(result.code, 429);
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('security audit records are HMAC chained and tampering is detected', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-security-audit-'));
    try {
        const configDir = path.join(temp, 'config');
        fs.mkdirSync(configDir);
        const result = runPhp(`
            require_once(${phpString(libPath)});
            fvplus_append_security_audit_event('mutation_authorized','ok',[
                'endpoint'=>'create.php','action'=>'','auditCategory'=>'folder.create','replayProtected'=>true
            ]);
            fvplus_append_security_audit_event('mutation_authorized','ok',[
                'endpoint'=>'delete.php','action'=>'','auditCategory'=>'folder.delete','replayProtected'=>true
            ]);
            $before=fvplus_get_security_audit_snapshot();
            $path=fvplus_security_audit_path();
            $events=json_decode(file_get_contents($path),true);
            $events[0]['status']='tampered';
            file_put_contents($path,json_encode($events));
            $after=fvplus_get_security_audit_snapshot();
            echo json_encode(['before'=>$before,'after'=>$after,'events'=>$events]);
        `, {
            FVPLUS_TEST_CONFIG_DIR: configDir,
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'),
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json')
        });
        assert.equal(result.before.status, 'healthy');
        assert.equal(result.before.chainValid, true);
        assert.equal(result.after.status, 'critical');
        assert.equal(result.after.chainValid, false);
        assert.equal(result.events.length, 2);
        assert.deepEqual(
            Object.keys(result.events[0]).sort(),
            [
                'action', 'auditCategory', 'endpoint', 'event', 'eventHash', 'id',
                'previousHash', 'replayProtected', 'schemaVersion', 'status',
                'timestamp', 'traceId', 'transactionId'
            ].sort()
        );
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('packaged runtime manifest excludes unrelated assets and detects modified executable code', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-runtime-integrity-'));
    try {
        fs.mkdirSync(path.join(temp, 'server'), { recursive: true });
        fs.mkdirSync(path.join(temp, 'scripts'), { recursive: true });
        fs.mkdirSync(path.join(temp, 'images'), { recursive: true });
        fs.mkdirSync(path.join(temp, 'langs'), { recursive: true });
        fs.writeFileSync(path.join(temp, 'Folder.page'), '<?php echo "safe";');
        fs.writeFileSync(path.join(temp, 'server/test.php'), '<?php echo "safe";');
        fs.writeFileSync(path.join(temp, 'scripts/test.js'), 'window.safe = true;');
        fs.writeFileSync(path.join(temp, 'images/ignored.svg'), '<svg/>');
        fs.writeFileSync(path.join(temp, 'langs/script.php'), '<?php echo "locale";');
        fs.writeFileSync(path.join(temp, 'langs/registry.php'), '<?php echo "registry";');
        fs.writeFileSync(path.join(temp, 'langs/catalog.json'), '{}');
        const manifestPath = path.join(temp, 'runtime-integrity.json');
        const generated = spawnSync(process.execPath, [
            generatorPath, '--root', temp, '--output', manifestPath
        ], { cwd: root, encoding: 'utf8' });
        assert.equal(generated.status, 0, generated.stderr || generated.stdout);
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        assert.deepEqual(
            manifest.files.map((entry) => entry.path),
            ['Folder.page', 'langs/registry.php', 'langs/script.php', 'scripts/test.js', 'server/test.php']
        );
        fs.writeFileSync(path.join(temp, 'icon-asset-pack.json'), '{"managed":true}');
        fs.writeFileSync(path.join(temp, 'scripts/obsolete.js'), 'window.obsolete = true;');
        fs.writeFileSync(path.join(temp, 'langs/obsolete.php'), '<?php echo "retired";');
        fs.unlinkSync(path.join(temp, 'langs/registry.php'));
        fs.appendFileSync(path.join(temp, 'langs/script.php'), '\n// modified');
        fs.appendFileSync(path.join(temp, 'server/test.php'), '\n// modified');
        const snapshot = runPhp(`
            require_once(${phpString(libPath)});
            echo json_encode(fvplus_get_runtime_integrity_snapshot('full'));
        `, {
            FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'config'),
            FVPLUS_TEST_SOURCE_DIR: temp,
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json')
        });
        assert.equal(snapshot.status, 'critical');
        assert.ok(snapshot.modifiedCount >= 1);
        assert.equal(snapshot.unexpectedCount, 2);
        assert.ok(snapshot.findings.some((finding) => finding.kind === 'missing' && finding.path === 'langs/registry.php'));
        assert.ok(snapshot.findings.some((finding) => finding.kind === 'modified' && finding.path === 'langs/script.php'));
        assert.ok(snapshot.findings.some((finding) => finding.kind === 'unexpected' && finding.path === 'langs/obsolete.php'));
        assert.ok(snapshot.findings.some((finding) => finding.kind === 'modified' && finding.path === 'server/test.php'));
        assert.ok(snapshot.findings.some((finding) => finding.kind === 'unexpected' && finding.path === 'scripts/obsolete.js'));
        assert.ok(!snapshot.findings.some((finding) => finding.path === 'icon-asset-pack.json'));
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('audit retention rolls over healthy events and preserves a broken history', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-audit-retention-'));
    try {
        fs.mkdirSync(path.join(temp, 'config'));
        const result = runPhp(`
            require_once(${phpString(libPath)});
            $path = fvplus_security_audit_path();
            $seed = fvplus_append_security_audit_event('fixture_event', 'ok');
            $secret = getConfiguredRequestToken();
            $events = [$seed];
            for ($index = 1; $index < FVPLUS_SECURITY_AUDIT_HISTORY_MAX; $index++) {
                $event = $seed;
                $event['id'] = 'record-' . $index;
                $event['previousHash'] = $events[$index - 1]['eventHash'];
                $event['eventHash'] = fvplus_security_event_hash($event, $secret);
                $events[] = $event;
            }
            writeJsonObjectWithLastGood($path, $events);
            fvplus_append_security_audit_event('fixture_rollover', 'ok');
            $healthy = fvplus_get_security_audit_snapshot();
            $retained = readJsonObjectFile($path);
            $retained[count($retained) - 2]['status'] = 'changed';
            $broken = json_encode($retained, JSON_THROW_ON_ERROR);
            file_put_contents($path, $broken);
            $mirror = file_get_contents(getLastGoodJsonPath($path));
            $append = fvplus_append_security_audit_event('fixture_after_damage', 'ok');
            echo json_encode([
                'healthy' => $healthy['chainValid'], 'retained' => $healthy['retained'],
                'oldestRemoved' => $retained[0]['id'] === 'record-1',
                'broken' => fvplus_get_security_audit_snapshot()['chainValid'],
                'unchanged' => file_get_contents($path) === $broken
                    && file_get_contents(getLastGoodJsonPath($path)) === $mirror,
                'append' => $append
            ], JSON_THROW_ON_ERROR);
        `, {
            FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'config'),
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'),
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json')
        });
        assert.deepEqual(result, { healthy: true, retained: 200, oldestRemoved: true, broken: false, unchanged: true, append: [] });
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('API exception records retain bounded operational evidence without exception text', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-api-log-'));
    try {
        const result = runPhp(`
            require_once(${phpString(libPath)});
            $logPath = fvplus_api_exception_log_path();
            file_put_contents($logPath, str_repeat('prior fixture record', 7000));
            fvplus_log_api_exception(new RuntimeException('private fixture exception text'));
            $content = file_get_contents($logPath);
            echo json_encode(['content' => $content, 'size' => strlen($content)], JSON_THROW_ON_ERROR);
        `, {
            FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'config'),
            FVPLUS_TEST_SOURCE_DIR: path.join(temp, 'runtime'),
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json')
        });
        assert.ok(result.size <= 131072);
        assert.match(result.content, /^\[.+\] \[trace:[a-f0-9]{16}\] \[transaction:[a-f0-9]{16}\] \[audit:unclassified\] HTTP 400\n$/);
        assert.doesNotMatch(result.content, /private fixture exception text|prior fixture record/);
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});

test('custom icon source dimensions are bounded before invoking a raster decoder', () => {
    const validation = path.join(pluginRoot, 'server/lib.custom-icon-validation.php');
    const foundation = path.join(pluginRoot, 'server/lib.custom-icon-endpoint-foundation.php');
    const result = runPhp(`
        require_once(${phpString(foundation)});
        require_once(${phpString(validation)});
        assertCustomIconPixelBudget(4096, 4096);
        $rejected = false;
        try {
            assertCustomIconPixelBudget(4097, 4096);
        } catch (RuntimeException $error) {
            $rejected = true;
        }
        echo json_encode(['rejected' => $rejected], JSON_THROW_ON_ERROR);
    `);
    assert.equal(result.rejected, true);
    const source = fs.readFileSync(validation, 'utf8');
    assert.ok(source.indexOf('assertCustomIconPixelBudget($width, $height);') < source.indexOf('@imagecreatefrompng'));
});

test('scheduled backup entry restricts execution before loading server state', () => {
    const source = fs.readFileSync(path.join(pluginRoot, 'scripts/scheduled_backup.php'), 'utf8');
    assert.match(source, /^<\?php\s+if \(PHP_SAPI !== 'cli'\) \{\s+http_response_code\(404\);\s+return;\s+\}\s+require_once/);
});

test('update cleanup removes retired runtime scripts and preserves current runtime, saved data and unknown-file detection', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-runtime-upgrade-'));
    try {
        const runtime = path.join(temp, 'runtime');
        fs.mkdirSync(path.join(runtime, 'scripts'), { recursive: true });
        const currentFiles = ['docker.runtime.layout-diagnostics.js', 'docker.runtime.diagnostics.js', 'folderviewplus.membership.js'];
        for (const file of currentFiles) {
            const target = path.join(runtime, 'scripts', file);
            fs.copyFileSync(path.join(pluginRoot, 'scripts', file), target);
            fs.chmodSync(target, 0o755);
        }
        const preserved = new Map([
            ['persistent/docker.json', '{"fixture":true}'],
            ['persistent/vm.prefs.json', '{"fixture":true}'],
            ['persistent/backups/fixture.json', '{"fixture":true}'],
            ['persistent/images/custom/fixture.svg', '<svg/>'],
            ['persistent/scripts/docker.runtime.layout-geometry.js', '// user override'],
            ['persistent/scripts/folderviewplus.membership-docker.js', '// user copy'],
            ['persistent/scripts/runtime.member-model.js', '// user override with the retired name'],
            ['other-plugin/scripts/docker.runtime.layout-geometry.js', '// other plugin']
        ]);
        for (const [file, contents] of preserved) {
            fs.mkdirSync(path.dirname(path.join(temp, file)), { recursive: true });
            fs.writeFileSync(path.join(temp, file), contents);
        }
        const manifestPath = path.join(runtime, 'runtime-integrity.json');
        const generated = spawnSync(process.execPath, [generatorPath, '--root', runtime, '--output', manifestPath], { encoding: 'utf8' });
        assert.equal(generated.status, 0, generated.stderr || generated.stdout);
        const env = { FVPLUS_TEST_SOURCE_DIR: runtime, FVPLUS_TEST_CONFIG_DIR: path.join(temp, 'persistent'),
            FVPLUS_TEST_SECURITY_STATE_PATH: path.join(temp, 'state.json') };
        // Windows cannot apply the packaged POSIX modes to this isolated fixture.
        runPhp(`
            if (PHP_OS_FAMILY === 'Windows') {
                $manifest=json_decode(file_get_contents(${phpString(manifestPath)}),true);
                foreach ($manifest['files'] as &$entry) {
                    $entry['mode']=sprintf('%04o',fileperms(${phpString(runtime)} . '/' . $entry['path']) & 0777);
                }
                file_put_contents(${phpString(manifestPath)},json_encode($manifest));
            }
            echo json_encode(true);
        `, env);
        const snapshot = () => runPhp(`require_once(${phpString(libPath)}); echo json_encode(fvplus_get_runtime_integrity_snapshot('full'));`, env);
        const manifest = fs.readFileSync(path.join(root, 'folderview.plus.plg'), 'utf8');
        const cleanup = manifest.match(/install_stage="obsolete runtime cleanup"([\s\S]*?)install_stage="icon pack activation"/)?.[1];
        assert.ok(cleanup, 'execute the actual post-extraction installer cleanup');
        const runCleanup = () => {
            const result = spawnSync('bash', ['-s'], { cwd: temp, input: `set -e\n${cleanup.replaceAll('&plugdir;', './runtime')}`, encoding: 'utf8' });
            assert.equal(result.status, 0, result.stderr || result.stdout);
        };
        runCleanup(); // Fresh installation has no retired files.
        assert.equal(snapshot().status, 'healthy');
        const retired = ['folderviewplus.native-organizer.js', 'docker.member-menu.js', 'docker.runtime.layout-geometry.js', 'runtime.member-model.js', 'folderviewplus.membership-docker.js'];
        for (const file of retired) fs.writeFileSync(path.join(runtime, 'scripts', file), '// retired installed module');
        assert.equal(snapshot().unexpectedCount, retired.length);
        runCleanup();
        assert.equal(snapshot().status, 'healthy');
        runCleanup(); // Subsequent updates must remain harmless.
        assert.equal(snapshot().status, 'healthy');
        for (const file of retired) assert.equal(fs.existsSync(path.join(runtime, 'scripts', file)), false);
        for (const file of currentFiles) assert.deepEqual(fs.readFileSync(path.join(runtime, 'scripts', file)), fs.readFileSync(path.join(pluginRoot, 'scripts', file)));
        for (const [file, contents] of preserved) assert.equal(fs.readFileSync(path.join(temp, file), 'utf8'), contents);
        fs.writeFileSync(path.join(runtime, 'scripts', 'unknown.js'), '// unexpected runtime content');
        runCleanup();
        const unknown = snapshot();
        assert.equal(unknown.status, 'critical');
        assert.deepEqual(unknown.findings, [{ kind: 'unexpected', path: 'scripts/unknown.js' }]);
    } finally {
        fs.rmSync(temp, { recursive: true, force: true });
    }
});
