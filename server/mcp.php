<?php
declare(strict_types=1);
require __DIR__ . '/mcp-core.php';

function http_out(int $status, ?array $body = null): never {
    http_response_code($status);
    if ($body !== null) { header('Content-Type: application/json'); echo mcp_json($body); }
    exit;
}
function rpc_result(mixed $id, mixed $result): never { http_out(200,['jsonrpc'=>'2.0','id'=>$id,'result'=>$result]); }
function rpc_error(mixed $id,int $code,string $message,int $status=200): never { http_out($status,['jsonrpc'=>'2.0','id'=>$id,'error'=>['code'=>$code,'message'=>$message]]); }
function tool_result(mixed $id,array $data,bool $error=false): never {
    rpc_result($id,['content'=>[['type'=>'text','text'=>mcp_json($data)]],'isError'=>$error]);
}

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
$origin=$_SERVER['HTTP_ORIGIN'] ?? null;
if ($origin !== null && $origin !== 'https://feature.ahmadzaenimubarok.my.id') http_out(403,['error'=>'Origin not allowed']);
$cfg=json_decode((string)@file_get_contents('/etc/peta-testing/mcp-access.json'),true);
$auth=$_SERVER['HTTP_AUTHORIZATION'] ?? '';
if (!is_array($cfg) || !is_string($cfg['token_sha256'] ?? null) || !preg_match('/^Bearer ([A-Za-z0-9_-]{32,128})$/iD',$auth,$m) || !hash_equals($cfg['token_sha256'],hash('sha256',$m[1]))) {
    header('WWW-Authenticate: Bearer realm="peta-testing"'); http_out(401,['error'=>'MCP token required']);
}
$allProjects=($cfg['all_projects'] ?? false) === true;
$scope=$cfg['project_ids'] ?? [];
if (!$allProjects && (!is_array($scope) || $scope === [] || count($scope)>100 || count(array_filter($scope,fn($v)=>is_int($v)&&$v>0))!==count($scope))) http_out(503,['error'=>'MCP project scope unavailable']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Allow: POST'); http_out(405); }
if (!preg_match('/^application\/json(?:\s*;|$)/i',$_SERVER['CONTENT_TYPE'] ?? '')) http_out(415);
$accept=strtolower($_SERVER['HTTP_ACCEPT'] ?? '');
if (!str_contains($accept,'application/json') || !str_contains($accept,'text/event-stream')) http_out(406);
$versions=['2025-11-25','2025-06-18','2025-03-26'];
$version=$_SERVER['HTTP_MCP_PROTOCOL_VERSION'] ?? null;
if ($version !== null && !in_array($version,$versions,true)) http_out(400,['error'=>'Unsupported MCP protocol version']);
$raw=file_get_contents('php://input',false,null,0,131073);
if ($raw===false || strlen($raw)>131072) http_out(413);
try { $msg=json_decode($raw,true,32,JSON_THROW_ON_ERROR); }
catch (JsonException) { rpc_error(null,-32700,'Parse error',400); }
if (!is_array($msg) || ($msg['jsonrpc'] ?? null)!=='2.0') rpc_error(null,-32600,'Invalid Request',400);
$method=$msg['method'] ?? null; $id=$msg['id'] ?? null; $params=$msg['params'] ?? [];
if (!array_key_exists('id',$msg) && is_string($method) && str_starts_with($method,'notifications/')) http_out(202);
if (!is_string($method) || (!is_int($id) && !is_string($id)) || !is_array($params)) rpc_error(null,-32600,'Invalid Request',400);

$obj=fn(array $props,array $required=[])=>['type'=>'object','properties'=>(object)$props,'required'=>$required,'additionalProperties'=>false];
$str=fn(int $max)=>['type'=>'string','minLength'=>1,'maxLength'=>$max];
$arr=fn(array $item)=>['type'=>'array','maxItems'=>40,'items'=>$item];
$pid=['type'=>'integer','minimum'=>1];
$page=$obj(['ref'=>$str(64),'name'=>$str(100),'route'=>$str(200),'evidence'=>$str(400)],['ref','name','route','evidence']);
$feature=$obj(['ref'=>$str(64),'page'=>$str(64),'name'=>$str(100),'evidence'=>$str(400)],['ref','page','name','evidence']);
$dep=$obj(['source'=>$str(64),'target'=>$str(64),'type'=>['type'=>'string','enum'=>['DATA','STATE','CALCULATION','WORKFLOW','PERMISSION','EVENT','VALIDATION']], 'trigger'=>$str(240),'condition'=>$str(240),'expected'=>$str(400),'evidence'=>$str(400)],['source','target','type','expected','evidence']);
$tools=[
    ['name'=>'list_projects','description'=>'List Peta Testing projects allowed by this MCP credential.','inputSchema'=>$obj([]),'annotations'=>['readOnlyHint'=>true,'openWorldHint'=>false]],
    ['name'=>'get_project_map','description'=>'Read the project map, version, activeRunId, and each feature’s latest test status and optional reason in that active run. No result means Belum diuji; no note means reason is null. Does not run or change tests.','inputSchema'=>$obj(['project_id'=>$pid],['project_id']),'annotations'=>['readOnlyHint'=>true,'openWorldHint'=>false]],
    ['name'=>'submit_screening_draft','description'=>'Submit additive feature mapping for owner approval, without changing the project. Use existing IDs or use distinct refs such as page_scores or feature_sync for new entries. Provide source evidence for every row. Do not submit links alone, test statuses, or secrets.','inputSchema'=>$obj(['project_id'=>$pid,'base_version'=>$pid,'summary'=>$str(240),'pages'=>$arr($page),'features'=>$arr($feature),'dependencies'=>$arr($dep)],['project_id','base_version','summary']),'annotations'=>['readOnlyHint'=>false,'destructiveHint'=>false,'idempotentHint'=>true,'openWorldHint'=>false]],
];
if ($method==='initialize') {
    $requested=$params['protocolVersion'] ?? null;
    if (!is_string($requested) || !is_array($params['clientInfo'] ?? null)) rpc_error($id,-32602,'Invalid initialize parameters');
    rpc_result($id,['protocolVersion'=>in_array($requested,$versions,true)?$requested:$versions[0],'capabilities'=>['tools'=>['listChanged'=>false]],'serverInfo'=>['name'=>'peta-testing','title'=>'Peta Testing','version'=>'0.1.0'],'instructions'=>'Inspect the source project on the client. List and read the destination project before submitting a draft. A draft is not a test result and only the owner can approve it.']);
}
if ($method==='ping') rpc_result($id,(object)[]);
if ($method==='tools/list') rpc_result($id,['tools'=>$tools]);
if ($method!=='tools/call') rpc_error($id,-32601,'Method not found');
$name=$params['name'] ?? null; $args=$params['arguments'] ?? [];
if (!in_array($name,array_column($tools,'name'),true) || !is_array($args)) rpc_error($id,-32602,'Unknown tool or invalid arguments');
try {
    $schema=$tools[array_search($name,array_column($tools,'name'),true)]['inputSchema'];
    if (array_diff(array_keys($args),array_keys((array)$schema['properties']))) throw new DomainException('Ada argumen yang tidak didukung.');
    $db=mcp_db();
    if ($name==='list_projects') {
        if ($allProjects) tool_result($id,['projects'=>$db->query('SELECT id,name,description,seed_key FROM projects ORDER BY id')->fetchAll(PDO::FETCH_ASSOC)]);
        $stmt=$db->prepare('SELECT id,name,description,seed_key FROM projects WHERE id IN ('.implode(',',array_fill(0,count($scope),'?')).') ORDER BY id');
        $stmt->execute(array_values($scope)); tool_result($id,['projects'=>$stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }
    $project=$args['project_id'] ?? null;
    if (!is_int($project) || $project<1 || (!$allProjects && !in_array($project,$scope,true))) throw new DomainException('Proyek tidak tersedia untuk token ini.');
    $stmt=$db->prepare('SELECT id,name,description,version,graph_version,snapshot FROM projects WHERE id=?'); $stmt->execute([$project]); $row=$stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) throw new DomainException('Proyek tidak tersedia untuk token ini.');
    $state=json_decode($row['snapshot'],true,48,JSON_THROW_ON_ERROR);
    if ($name==='get_project_map') tool_result($id,['project_id'=>$project,'name'=>$row['name'],'version'=>(int)$row['version']]+mcp_visible_map($state));
    $base=$args['base_version'] ?? null;
    if (!is_int($base) || $base<1) throw new DomainException('base_version wajib berupa versi hasil get_project_map.');
    $proposal=mcp_proposal($args);
    $digest=hash('sha256',mcp_json([$base,$proposal]));
    $lookup=$db->prepare('SELECT id,status FROM mcp_drafts WHERE project_id=? AND fingerprint=?');
    $lookup->execute([$project,$digest]); $existing=$lookup->fetch(PDO::FETCH_ASSOC);
    if (!$existing) {
        if (!mcp_graph_base_is_current($row,$base)) throw new DomainException('Peta sudah berubah. Baca ulang sebelum mengirim draft.');
        mcp_apply_proposal($state,$proposal); // Validation only; this credential cannot approve.
        $limit=$db->prepare("SELECT COUNT(*) FROM mcp_drafts WHERE project_id=? AND created_at > NOW() - INTERVAL 1 HOUR"); $limit->execute([$project]);
        if ((int)$limit->fetchColumn()>=20) throw new DomainException('Batas draft per jam tercapai.');
        $add=$db->prepare('INSERT INTO mcp_drafts (project_id,base_version,fingerprint,proposal) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)');
        $add->execute([$project,$base,$digest,mcp_json($proposal)]);
        $lookup->execute([$project,$digest]); $existing=$lookup->fetch(PDO::FETCH_ASSOC);
    }
    $draftId=(int)$existing['id'];
    tool_result($id,['draft_id'=>$draftId,'status'=>$existing['status'],'project_id'=>$project,'review_url'=>"https://feature.ahmadzaenimubarok.my.id/mcp/review?project_id=$project&draft=$draftId#draft-$draftId",'pages'=>count($proposal['pages']),'features'=>count($proposal['features']),'dependencies'=>count($proposal['dependencies'])]);
} catch (DomainException $e) { tool_result($id,['error'=>$e->getMessage()],true); }
catch (Throwable $e) { error_log('Peta MCP request failed: '.$e::class); rpc_error($id,-32603,'Internal error'); }
