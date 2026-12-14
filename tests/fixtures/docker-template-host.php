<?php
// Loaded as the fake host SDK's first include through the plugin bootstrap.
$docroot = $_SERVER['DOCUMENT_ROOT'];
$dockerManPaths = [
    'templates-user' => "$docroot/templates-user",
    'templates-usb' => "$docroot/templates-default",
    'autostart-file' => "$docroot/autostart",
    'webui-info' => "$docroot/docker.json"
];
$driver = ['fixture-net' => 'bridge'];
$dockercfg = ['fixture' => true];

class DockerUtil {
    public static function loadJSON(string $path): array { return []; }
    public static function ensureImageTag(string $image): string {
        if ($image === 'fixture-index-error/image:latest') {
            throw new RuntimeException('Synthetic index error at /private-template-path/index.xml');
        }
        return $image;
    }
    public static function driver(): array { return []; }
    public static function host(): string { return '192.0.2.10'; }
}

class DockerUpdate {
    public function getUpdateStatus(string $image): bool { return false; }
}

class DockerTemplates {
    public static int $lookupCount = 0;

    public function getTemplates(string $scope): array {
        global $dockerManPaths;
        self::$lookupCount++;
        if (getenv('FVPLUS_FIXTURE_TEMPLATE_ENUMERATION_ERROR') === '1') {
            throw new RuntimeException('Synthetic enumeration error at /private-template-path/lookup');
        }
        if ($scope !== 'all' || !isset($dockerManPaths['templates-user'], $dockerManPaths['templates-usb'])) {
            throw new RuntimeException('Fixture SDK template paths are unavailable.');
        }
        $files = [];
        foreach (['templates-user', 'templates-usb'] as $key) {
            foreach (glob($dockerManPaths[$key] . '/*.xml') ?: [] as $file) {
                $files[] = ['path' => $file];
            }
        }
        return $files;
    }
}

class DockerClient {
    public function getDockerJSON(string $uri, string $method = 'GET', &$status = null, ?callable $read = null): ?array {
        if (getenv('FVPLUS_FIXTURE_TEMPLATE_INVENTORY_UNAVAILABLE') === '1') return null;
        $containers = [
            ['Id' => str_repeat('a', 64), 'Names' => ['/fixture-managed'], 'HostConfig' => ['NetworkMode' => 'fixture-net']],
            ['Id' => str_repeat('b', 64), 'Names' => ['/fixture-no-template'], 'HostConfig' => ['NetworkMode' => 'host']],
            ['Id' => str_repeat('c', 64), 'Names' => ['/fixture-compose'], 'HostConfig' => ['NetworkMode' => 'host']]
        ];
        foreach ($containers as &$container) {
            $container['Image'] = 'fixture/image:latest';
            $container['Labels'] = [
                'net.unraid.docker.managed' => $container['Id'][0] === 'c' ? 'composeman' : 'dockerman'
            ];
        }
        unset($container);
        $status = true;
        if ($read !== null) $read(json_encode($containers));
        return $containers;
    }

    public function getContainerDetails(string $id): array {
        $row = match ($id[0]) { 'a' => 'fixture-managed', 'b' => 'fixture-no-template', 'c' => 'fixture-compose' };
        return [
            'Name' => "/$row",
            'Config' => ['Image' => 'fixture/image:latest', 'Labels' => [
                'net.unraid.docker.managed' => $id[0] === 'c' ? 'composeman' : 'dockerman'
            ]],
            'State' => ['Running' => false],
            'HostConfig' => ['NetworkMode' => $id[0] === 'a' ? 'fixture-net' : 'host']
        ];
    }
}

class Libvirt {
    public function connect(): bool { return true; }
    public function get_domains(): array { return []; }
}
