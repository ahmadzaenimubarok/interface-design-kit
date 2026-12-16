<?php
declare(strict_types=1);

function mcp_db(): PDO {
    return new PDO('mysql:unix_socket=/run/mysqld/mysqld.sock;dbname=peta_testing;charset=utf8mb4', 'peta_testing_app', '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]);
}
function mcp_json(mixed $data): string {
    return json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
function mcp_graph_base_is_current(array $project, int $base): bool {
    return $base >= (int)($project['graph_version'] ?? $project['version']) && $base <= (int)$project['version'];
}
function mcp_text(array $input, string $key, int $max, bool $optional = false): string {
    $v = $input[$key] ?? ($optional ? '' : null);
    if (!is_string($v) || mb_strlen($v) > $max || (!$optional && trim($v) === '')) throw new DomainException("Kolom $key tidak valid.");
    return trim($v);
}
function mcp_ref(array $input, string $key): string {
    $ref = mcp_text($input, $key, 64);
    if (!preg_match('/^[A-Za-z][A-Za-z0-9_-]*$/D', $ref)) throw new DomainException("Referensi $key tidak valid.");
    return $ref;
}
function mcp_items(array $input, string $key): array {
    $rows = $input[$key] ?? [];
    if (!is_array($rows) || !array_is_list($rows) || count($rows) > 40) throw new DomainException("$key maksimal 40 entri per usulan.");
    foreach ($rows as $row) if (!is_array($row) || array_is_list($row)) throw new DomainException("Entri $key tidak valid.");
    return $rows;
}
function mcp_proposal(array $input): array {
    $draft = ['summary'=>mcp_text($input,'summary',240),'pages'=>[],'features'=>[],'dependencies'=>[]];
    foreach (mcp_items($input,'pages') as $r) {
        $route = mcp_text($r,'route',200);
        if (!str_starts_with($route,'/') || str_starts_with($route,'//')) throw new DomainException('Route harus berupa path aplikasi, bukan URL lain.');
        $draft['pages'][] = ['ref'=>mcp_ref($r,'ref'),'name'=>mcp_text($r,'name',100),'route'=>$route,'evidence'=>mcp_text($r,'evidence',400)];
    }
    foreach (mcp_items($input,'features') as $r) {
        $draft['features'][] = ['ref'=>mcp_ref($r,'ref'),'page'=>mcp_ref($r,'page'),'name'=>mcp_text($r,'name',100),'evidence'=>mcp_text($r,'evidence',400)];
    }
    foreach (mcp_items($input,'dependencies') as $r) {
        $type = mcp_text($r,'type',20);
        if (!in_array($type,['DATA','STATE','CALCULATION','WORKFLOW','PERMISSION','EVENT','VALIDATION'],true)) throw new DomainException('Jenis dependency tidak berlaku.');
        $draft['dependencies'][] = ['source'=>mcp_ref($r,'source'),'target'=>mcp_ref($r,'target'),'type'=>$type,
            'trigger'=>mcp_text($r,'trigger',240,true),'condition'=>mcp_text($r,'condition',240,true),'expected'=>mcp_text($r,'expected',400),'evidence'=>mcp_text($r,'evidence',400)];
    }
    if (!$draft['pages'] && !$draft['features'] && !$draft['dependencies']) throw new DomainException('Usulan kosong.');
    return $draft;
}
function mcp_visible_map(array $state): array {
    $activeRunId = $state['activeRunId'] ?? null;
    $latest = [];
    // Match the UI: the last recorded result for this feature in the active run wins.
    if ($activeRunId !== null) foreach ($state['results'] ?? [] as $result) {
        if (($result['runId'] ?? null) === $activeRunId && is_string($result['featureId'] ?? null)) {
            $latest[$result['featureId']] = $result;
        }
    }
    $archived = [];
    $features = [];
    foreach ($state['features'] as $f) {
        if (($f['archived'] ?? false) === true) { $archived[$f['id']] = true; continue; }
        $result = $latest[$f['id']] ?? [];
        $note = $result['note'] ?? null;
        $f['status'] = $result['status'] ?? 'Belum diuji';
        $f['reason'] = is_string($note) && trim($note) !== '' ? $note : null;
        $features[] = $f;
    }
    return ['activeRunId'=>$activeRunId, 'pages'=>$state['pages'],
        'features'=>$features,
        'dependencies'=>array_values(array_filter($state['deps'], fn($d) => !isset($archived[$d['sourceId']]) && !isset($archived[$d['targetId']]))),
    ];
}

function mcp_apply_proposal(array $state, array $proposal): array {
    $pages = $features = $reservedFeatureIds = $routes = $names = $edges = [];
    foreach ($state['pages'] as $p) { $pages[$p['id']]=$p['id']; $routes[$p['route']]=true; }
    foreach ($state['features'] as $f) {
        $reservedFeatureIds[$f['id']]=true;
        if (($f['archived'] ?? false) === true) continue;
        $features[$f['id']]=$f['id']; $names[$f['pageId'].'|'.mb_strtolower(trim($f['name']))]=true;
    }
    foreach ($state['deps'] as $d) if ($d['active']) $edges[$d['sourceId'].'|'.$d['targetId'].'|'.$d['type']]=true;
    foreach ($proposal['pages'] as $p) {
        if (isset($pages[$p['ref']]) || isset($routes[$p['route']]) || preg_match('/^P-[0-9]+$/D',$p['ref'])) throw new DomainException('Ref atau route halaman sudah ada. Gunakan ID halaman yang sudah ada.');
        $id = sprintf('P-%03d', count($state['pages'])+1);
        if (isset($pages[$id])) throw new DomainException('ID halaman berikutnya bentrok.');
        $pages[$p['ref']]=$id; $pages[$id]=$id; $routes[$p['route']]=true;
        $state['pages'][] = ['id'=>$id,'name'=>$p['name'],'route'=>$p['route'],'sourceEvidence'=>$p['evidence']];
    }
    foreach ($proposal['features'] as $f) {
        $page = $pages[$f['page']] ?? null;
        if ($page === null) throw new DomainException('Halaman fitur tidak ditemukan di proyek ini.');
        $key = $page.'|'.mb_strtolower($f['name']);
        if (isset($features[$f['ref']]) || isset($names[$key]) || preg_match('/^F-[0-9]+$/D',$f['ref'])) throw new DomainException('Ref atau fitur sudah ada di halaman itu. Gunakan ID fitur yang sudah ada.');
        $id = sprintf('F-%03d', count($state['features'])+1);
        if (isset($reservedFeatureIds[$id])) throw new DomainException('ID fitur berikutnya bentrok.');
        $reservedFeatureIds[$id]=true;
        $features[$f['ref']]=$id; $features[$id]=$id; $names[$key]=true;
        $state['features'][] = ['id'=>$id,'pageId'=>$page,'name'=>$f['name'],'criticality'=>'Medium','sourceEvidence'=>$f['evidence']];
    }
    foreach ($proposal['dependencies'] as $d) {
        $from=$features[$d['source']] ?? null; $to=$features[$d['target']] ?? null;
        if (!$from || !$to || $from===$to) throw new DomainException('Dependency harus mengarah ke dua fitur berbeda di proyek ini.');
        $key=$from.'|'.$to.'|'.$d['type'];
        if (isset($edges[$key])) throw new DomainException('Dependency tersebut sudah ada.');
        $edges[$key]=true;
        $id=sprintf('DEP-%03d',count($state['deps'])+1);
        foreach ($state['deps'] as $prior) if ($prior['id']===$id) throw new DomainException('ID dependency berikutnya bentrok.');
        $state['deps'][]=['id'=>$id,'sourceId'=>$from,'targetId'=>$to,'type'=>$d['type'],'trigger'=>$d['trigger'],'condition'=>$d['condition'],'conditionKnown'=>false,'expected'=>$d['expected'],'criticality'=>'Medium','active'=>true,'sourceEvidence'=>$d['evidence']];
    }
    $last = end($state['revisions']);
    $state['revisions'][] = ['revision'=>(int)($last['revision'] ?? 0)+1,'note'=>'Usulan agent disetujui: '.$proposal['summary'],'at'=>(new DateTimeImmutable('now',new DateTimeZone('Asia/Jakarta')))->format('d/m/Y H:i')];
    return $state;
}
