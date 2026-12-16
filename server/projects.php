<?php
declare(strict_types=1);
require __DIR__ . '/owner-session.php';
require __DIR__ . '/collaboration.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function reply(int $status, array $payload): never {
    http_response_code($status);
    echo json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function body(): array {
    // A same-origin browser request adds this header. Cross-origin forms cannot.
    if (($_SERVER['HTTP_X_PETA_REQUEST'] ?? '') !== '1' ||
        !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
        reply(415, ['error' => 'Permintaan JSON tidak valid.']);
    }
    $raw = file_get_contents('php://input', false, null, 0, 2_000_001);
    if ($raw === false || strlen($raw) > 2_000_000) reply(413, ['error' => 'Data terlalu besar.']);
    try { $input = json_decode($raw, true, 48, JSON_THROW_ON_ERROR); }
    catch (JsonException) { reply(400, ['error' => 'JSON tidak valid.']); }
    if (!is_array($input)) reply(400, ['error' => 'Data tidak valid.']);
    return $input;
}

function validateSnapshot(mixed $snapshot): array {
    if (!is_array($snapshot) || !is_string($snapshot['activeRunId'] ?? null)) {
        reply(422, ['error' => 'Snapshot proyek tidak valid.']);
    }
    $keys = ['pages', 'features', 'deps', 'runs', 'results', 'impacts', 'revisions'];
    $state = ['activeRunId' => $snapshot['activeRunId']];
    foreach ($keys as $key) {
        $rows = $snapshot[$key] ?? null;
        if (!is_array($rows) || !array_is_list($rows)) reply(422, ['error' => 'Format data proyek tidak valid.']);
        foreach ($rows as $row) {
            if (!is_array($row) || array_is_list($row)) reply(422, ['error' => 'Entri proyek tidak valid.']);
        }
        $state[$key] = $rows;
    }
    $ids = [];
    foreach (['pages', 'features', 'deps', 'runs', 'results', 'impacts'] as $key) {
        $ids[$key] = [];
        foreach ($state[$key] as $row) {
            $id = $row['id'] ?? null;
            if (!is_string($id) || !preg_match('/^[A-Za-z0-9_-]{1,100}$/D', $id) || isset($ids[$key][$id])) {
                reply(422, ['error' => 'ID entri proyek tidak valid atau ganda.']);
            }
            $ids[$key][$id] = true;
        }
    }
    if (!isset($ids['runs'][$state['activeRunId']])) reply(422, ['error' => 'Run aktif tidak ditemukan.']);
    $refs = [
        'features' => ['pageId' => 'pages'],
        'deps' => ['sourceId' => 'features', 'targetId' => 'features'],
        'results' => ['runId' => 'runs', 'featureId' => 'features'],
        'impacts' => ['runId' => 'runs', 'sourceResultId' => 'results', 'sourceFeatureId' => 'features', 'targetFeatureId' => 'features'],
    ];
    foreach ($refs as $key => $requirements) {
        foreach ($state[$key] as $row) {
            foreach ($requirements as $field => $target) {
                $ref = $row[$field] ?? null;
                if (!is_string($ref) || !isset($ids[$target][$ref])) reply(422, ['error' => 'Referensi entri tidak ditemukan di proyek ini.']);
            }
        }
    }
    return $state;
}

try {
    if (!peta_owner_is_logged_in()) reply(401, ['error' => 'Login diperlukan.']);
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, ['GET', 'POST', 'PUT'], true)) {
        header('Allow: GET, POST, PUT');
        reply(405, ['error' => 'Metode tidak didukung.']);
    }
    $db = new PDO('mysql:unix_socket=/run/mysqld/mysqld.sock;dbname=peta_testing;charset=utf8mb4', 'peta_testing_app', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
    if ($path === '/api/projects' && $method === 'GET') {
        $projects = $db->query('SELECT id, name, description, seed_key FROM projects ORDER BY seed_key IS NULL, id')->fetchAll(PDO::FETCH_ASSOC);
        reply(200, ['projects' => $projects]);
    }
    if ($path === '/api/projects' && $method === 'POST') {
        $input = body();
        $name = is_string($input['name'] ?? null) ? trim($input['name']) : '';
        $desc = is_string($input['description'] ?? null) ? trim($input['description']) : '';
        if ($name === '' || mb_strlen($name) > 100 || mb_strlen($desc) > 400) reply(422, ['error' => 'Nama proyek wajib diisi, maksimal 100 karakter.']);
        $now = (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->format('d/m/Y H:i');
        $state = ['project' => ['name' => $name, 'description' => $desc], 'pages' => [], 'features' => [], 'deps' => [],
            'runs' => [['id' => 'RUN-11', 'name' => 'Run #11', 'build' => '—', 'environment' => '—', 'revision' => 1, 'startedAt' => $now]],
            'activeRunId' => 'RUN-11', 'results' => [], 'impacts' => [], 'revisions' => [['revision' => 1, 'note' => 'Proyek dibuat', 'at' => $now]]];
        $db->prepare('INSERT INTO projects (name, description, snapshot) VALUES (?, ?, ?)')->execute([$name, $desc, json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        reply(201, ['project' => ['id' => (int)$db->lastInsertId(), 'name' => $name, 'description' => $desc, 'seed_key' => null], 'version' => 1, 'state' => $state]);
    }
    if (!is_string($path) || !preg_match('#^/api/projects/([1-9][0-9]{0,9})$#D', $path, $match)) reply(404, ['error' => 'Endpoint tidak ditemukan.']);
    $id = (int)$match[1];
    if ($method === 'POST') {
        if (($_GET['live'] ?? null) !== '1') { header('Allow: GET, PUT'); reply(405, ['error'=>'Metode tidak didukung.']); }
        $input=body();
        $tab=$input['tab'] ?? null;
        $leave=$input['leave'] ?? false;
        if (!is_string($tab) || !preg_match('/^[a-f0-9]{32}$/D',$tab) || !is_bool($leave)) reply(422,['error'=>'Sesi kolaborasi tidak valid.']);
        try { $cursor=peta_presence_cursor($input['cursor'] ?? null); }
        catch (DomainException $e) { reply(422,['error'=>$e->getMessage()]); }
        $featureId=$input['featureId'] ?? null;
        if ($featureId!==null && (!is_string($featureId) || !preg_match('/^[A-Za-z0-9_-]{1,100}$/D',$featureId))) reply(422,['error'=>'ID fitur tidak valid.']);
        $check=$db->prepare('SELECT version FROM projects WHERE id=?');
        $check->execute([$id]);
        $liveVersion=$check->fetchColumn();
        if ($liveVersion===false) reply(404,['error'=>'Proyek tidak ditemukan.']);
        reply(200,['version'=>(int)$liveVersion,'peers'=>peta_presence_exchange($id,$tab,$cursor,$leave,$featureId)]);
    }
    $stmt = $db->prepare('SELECT id, name, description, seed_key, version, snapshot FROM projects WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) reply(404, ['error' => 'Proyek tidak ditemukan.']);
    $project = array_intersect_key($row, array_flip(['id', 'name', 'description', 'seed_key']));
    if ($method === 'GET') reply(200, ['project' => $project, 'version' => (int)$row['version'], 'state' => json_decode($row['snapshot'], true, 48, JSON_THROW_ON_ERROR)]);
    $input = body();
    $version = $input['version'] ?? null;
    if (!is_int($version) || $version < 1) reply(422, ['error' => 'Revisi data tidak valid.']);
    $state = validateSnapshot($input['state'] ?? null);
    $state['project'] = ['name' => $row['name'], 'description' => $row['description']];
    $changedGraph=peta_graph_changed(json_decode($row['snapshot'],true,48,JSON_THROW_ON_ERROR),$state);
    $save = $db->prepare('UPDATE projects SET snapshot=?, graph_version=IF(?,version+1,COALESCE(graph_version,version)), version=version+1 WHERE id=? AND version=?');
    $save->execute([json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), (int)$changedGraph, $id, $version]);
    if ($save->rowCount() !== 1) reply(409, ['error' => 'Proyek berubah di tab lain. Muat ulang untuk membuka versi terbaru.']);
    reply(200, ['version' => $version + 1]);
} catch (Throwable $error) {
    error_log('Peta projects API: ' . $error->getMessage());
    reply(500, ['error' => 'Penyimpanan proyek sedang tidak tersedia.']);
}
