<?php
declare(strict_types=1);
require __DIR__ . '/owner-session.php';
require __DIR__ . '/ai-search.php';
require __DIR__ . '/ai-provider.php';

const PETA_AI_DIR = '/var/lib/peta-testing-ai';
const PETA_AI_HOSTS = '/etc/peta-testing-ai/allowed-hosts';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
ini_set('display_errors', '0');
umask(0027);
ignore_user_abort(true);

function peta_ai_reply(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function peta_ai_body(): array {
    $raw = file_get_contents('php://input', false, null, 0, 8193);
    if ($raw === false || strlen($raw) > 8192) throw new PetaAiError(413, 'payload', 'Permintaan terlalu besar.');
    try { $data = json_decode($raw, true, 12, JSON_THROW_ON_ERROR); }
    catch (JsonException) { throw new PetaAiError(400, 'payload', 'Permintaan JSON tidak valid.'); }
    if (!is_array($data) || !str_starts_with(ltrim($raw), '{')) throw new PetaAiError(400, 'payload', 'Permintaan JSON tidak valid.');
    return $data;
}

function peta_ai_settings_for_call(): array {
    $config = peta_ai_load(PETA_AI_DIR . '/config.json');
    if (!peta_ai_ready($config)) throw new PetaAiError(409, 'not_configured', 'Lengkapi Pengaturan AI sebelum mencari atau mengetes koneksi.');
    return $config;
}

function peta_ai_project(PDO $db, int $id): array {
    $stmt = $db->prepare('SELECT COALESCE(graph_version, version) AS graph_version, snapshot FROM projects WHERE id=?');
    $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) throw new PetaAiError(404, 'not_found', 'Proyek tidak ditemukan.');
    return [(int)$row['graph_version'], json_decode($row['snapshot'], true, 48, JSON_THROW_ON_ERROR)];
}

function peta_ai_search_request(array $input, callable $resolve, callable $provider): array {
    $id = $input['projectId'] ?? null;
    $raw = $input['query'] ?? null;
    $force = $input['bypassCache'] ?? false;
    if (!is_int($id) || $id < 1 || $id > 4294967295 || !is_string($raw) || !is_bool($force) || trim($raw) === '') {
        throw new PetaAiError(422, 'search_input', 'Pilih proyek dan masukkan pertanyaan.');
    }
    $query = mb_substr($raw, 0, 500, 'UTF-8');
    $normalized = mb_strtolower(trim(preg_replace('/\s+/u', ' ', $query) ?? ''), 'UTF-8');
    if ($normalized === '') throw new PetaAiError(422, 'search_input', 'Masukkan pertanyaan dalam 500 karakter pertama.');
    $db = new PDO('mysql:unix_socket=/run/mysqld/mysqld.sock;dbname=peta_testing;charset=utf8mb4', 'peta_testing_app', '', [
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES=>false,
    ]);
    [$graphVersion, $snapshot] = peta_ai_project($db, $id);
    $settings = peta_ai_settings_for_call();
    $key = hash('sha256', $id . ':' . $graphVersion . ':' . hash('sha256', $normalized) . ':' . peta_ai_settings_hash($settings));
    $payload = null;
    if (!$force) {
        $stmt = $db->prepare('SELECT payload FROM ai_search_cache WHERE project_id=? AND cache_key=? AND created_at > CURRENT_TIMESTAMP - INTERVAL 24 HOUR');
        $stmt->execute([$id, $key]);
        $row = $stmt->fetchColumn();
        if ($row !== false) $payload = json_decode($row, true, 48, JSON_THROW_ON_ERROR);
    }
    $cacheHit = $payload !== null;
    if (!$cacheHit) {
        $target = null;
        $payload = peta_ai_compose($snapshot, $query, static function (string $stage, array $data) use ($settings, $resolve, $provider, &$target) {
            if ($target === null) {
                $target = peta_ai_destination($settings, peta_ai_hosts(PETA_AI_HOSTS), $resolve);
                peta_ai_take_quota(PETA_AI_DIR, $settings['dailyLimit']);
            }
            return $provider($settings, $target, $stage, $data);
        });
    }
    // Capture current tests/impacts after provider wait or cache lookup. Never hydrate against another graph.
    [$currentGraph, $latest] = peta_ai_project($db, $id);
    if ($currentGraph !== $graphVersion) throw new PetaAiError(409, 'graph_changed', 'Peta berubah saat mencari. Jalankan pencarian kembali.');
    if (!$cacheHit) {
        $prune = $db->prepare('DELETE FROM ai_search_cache WHERE project_id=? AND (graph_version < ? OR created_at <= CURRENT_TIMESTAMP - INTERVAL 24 HOUR)');
        $prune->execute([$id, $graphVersion]);
        $put = $db->prepare('INSERT INTO ai_search_cache (project_id, graph_version, cache_key, payload) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE payload=VALUES(payload), created_at=CURRENT_TIMESTAMP');
        $put->execute([$id, $graphVersion, $key, json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
    }
    return peta_ai_live($payload, $latest) + ['projectId'=>$id, 'graphVersion'=>$graphVersion, 'cacheHit'=>$cacheHit];
}

try {
    if (!peta_owner_is_logged_in()) peta_ai_reply(401, ['code'=>'login', 'error'=>'Sesi berakhir. Muat ulang halaman untuk masuk lagi.']);
    if (($_SERVER['HTTP_X_PETA_REQUEST'] ?? '') !== '1' || !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
        peta_ai_reply(415, ['code'=>'header', 'error'=>'Permintaan JSON tidak valid.']);
    }
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    $methods = ['/api/ai/settings'=>['GET','PUT'], '/api/ai/test'=>['POST'], '/api/ai/search'=>['POST']];
    if (!is_string($path) || !isset($methods[$path])) peta_ai_reply(404, ['code'=>'not_found','error'=>'Endpoint tidak ditemukan.']);
    if (!in_array($method, $methods[$path], true)) {
        header('Allow: ' . implode(', ', $methods[$path]));
        peta_ai_reply(405, ['code'=>'method','error'=>'Metode tidak didukung.']);
    }
    $resolve = 'peta_ai_dns';
    $provider = 'peta_ai_call';
    if ($path === '/api/ai/settings') {
        $file = PETA_AI_DIR . '/config.json';
        $data = $method === 'GET' ? peta_ai_public_settings(peta_ai_load($file)) :
            peta_ai_save($file, peta_ai_body(), peta_ai_hosts(PETA_AI_HOSTS), $resolve);
    } else {
        $input = peta_ai_body();
        $lock = PETA_AI_DIR . '/session-' . hash('sha256', session_id()) . '.lock';
        $data = peta_ai_locked($lock, static function () use ($path, $input, $resolve, $provider) {
            if ($path === '/api/ai/search') return peta_ai_search_request($input, $resolve, $provider);
            $settings = peta_ai_settings_for_call();
            $target = peta_ai_destination($settings, peta_ai_hosts(PETA_AI_HOSTS), $resolve);
            peta_ai_take_quota(PETA_AI_DIR, $settings['dailyLimit']);
            $result = $provider($settings, $target, 'test', []);
            if (($result['ok'] ?? null) !== true) throw peta_ai_bad_output();
            return ['ok'=>true];
        }, false);
    }
    peta_ai_reply(200, $data);
} catch (PetaAiError $e) {
    if ($e->status >= 500) error_log('Peta AI rejected request: ' . $e->kind);
    peta_ai_reply($e->status, ['code'=>$e->kind,'error'=>$e->getMessage()]);
} catch (Throwable $e) {
    // Never log query, provider response body, connection URL, or credential.
    error_log('Peta AI internal failure: ' . get_class($e) . ' at ' . basename($e->getFile()) . ':' . $e->getLine());
    peta_ai_reply(503, ['code'=>'storage', 'error'=>'Pencarian AI sedang tidak tersedia.']);
}
