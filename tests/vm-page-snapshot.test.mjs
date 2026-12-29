import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const server = path.resolve('src/folderview.plus/usr/local/emhttp/plugins/folderview.plus/server');

test('the VM tab keeps display and action data without reading disk XML or using the full runtime cache', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fvplus-vm-page-'));
    const log = path.join(root, 'sample.log');
    fs.writeFileSync(log, 'sample');
    try {
        const php = `
            $server = $argv[1];
            require "$server/lib.runtime-snapshot.php";
            eval('?>' . str_replace('/var/log/libvirt/qemu/', './', file_get_contents("$server/lib.runtime-info.php")));
            $lv = new class {
                public bool $allowXml = false;
                function get_domains() { return ['sample']; }
                function get_domain_by_name($name) { return $name; }
                function domain_get_info($res) { return ['state' => 1, 'nrVirtCpu' => 3, 'maxMem' => 2048]; }
                function domain_state_translate($state) { return 'running'; }
                function domain_get_uuid($res) { return 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'; }
                function domain_get_description($res) { return 'Example'; }
                function domain_get_autostart($res) { return true; }
                function domain_get_icon_url($res) { return '/sample.png'; }
                function domain_get_xml($res) {
                    if (!$this->allowXml) throw new Exception('VM tab requested domain XML');
                    return '<domain><devices><disk><source file="sample.log"/></disk></devices></domain>';
                }
            };
            function ensureType($type) { return $type; }
            function normalizeBool($value, $default) { return $value === '1'; }
            function fv3_debug_log($message) {}
            function withConfigMutationLock($callback) { return $callback(); }
            function readOrderedFolderConfigUnlocked($type) { return ['folders' => [], 'prefs' => []]; }
            function readUserPrefs($type) { return '[]'; }
            function readDockerNativePageOrder() { return []; }
            function composeDockerSavedOrder(...$args) { return []; }
            function readConfigMetadata($type, $reconcile) { return ['folderRevision' => 2]; }
            function readInfoCached($type, $mode, $ttl, $force) {
                if ($type !== 'vm' || $mode !== 'full') return [];
                if (!$GLOBALS['lv']->allowXml) throw new Exception('VM tab touched the full cache');
                return readInfo($type);
            }
            function emitNoCachePageHeaders() {}
            function fvplus_json_try($callback) { $GLOBALS['response'] = $callback(); }
            function snapshot($flag, $type = 'vm', $mode = 'full') {
                $_SERVER['REQUEST_METHOD'] = 'GET';
                $_GET = $_REQUEST = compact('type', 'mode') + ($flag === null ? [] : ['vmPage' => $flag]);
                $endpoint = file_get_contents($GLOBALS['server'] . '/runtime_snapshot.php');
                eval(substr($endpoint, strpos($endpoint, 'emitNoCachePageHeaders();')));
                return $GLOBALS['response'];
            }
            $page = snapshot('1');
            $state = snapshot('1', 'vm', 'state');
            $docker = snapshot('1', 'docker');
            $lv->allowXml = true;
            $full = snapshot(null);
            $other = snapshot('true');
            $xml = function_exists('simplexml_load_string');
            echo json_encode(compact('page', 'state', 'docker', 'full', 'other', 'xml'), JSON_THROW_ON_ERROR);
        `;
        const { page, state, docker, full, other, xml } = JSON.parse(execFileSync('php', ['-r', php, server], {
            cwd: root, encoding: 'utf8', timeout: 10000
        }));
        assert.equal(page.mode, 'full');
        assert.deepEqual(page.runtime.sample, {
            uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', name: 'sample', description: 'Example', autostart: true,
            state: 'running', icon: '/sample.png', logs: 'libvirt/qemu/sample.log'
        });
        assert.deepEqual(full.runtime.sample, { ...page.runtime.sample, vcpus: 3, memoryKiB: 2048, storageBytes: xml ? 6 : 0 });
        assert.equal(page.snapshotToken, full.snapshotToken);
        assert.deepEqual(other.runtime, full.runtime);
        assert.deepEqual(state.runtime, []);
        assert.deepEqual(docker.runtime, []);
    } finally {
        fs.unlinkSync(log);
        fs.rmdirSync(root);
    }
});
