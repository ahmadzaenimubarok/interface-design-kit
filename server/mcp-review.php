<?php
declare(strict_types=1);
require __DIR__ . '/mcp-core.php';

header('Cache-Control: no-store');
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REMOTE_USER'] ?? '') !== 'ahmad') { http_response_code(401); exit('Login diperlukan.'); }
if (!in_array($_SERVER['REQUEST_METHOD'],['GET','POST'],true)) { header('Allow: GET, POST'); http_response_code(405); exit; }
session_name('peta_review');
session_set_cookie_params(['path'=>'/mcp/review','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
ini_set('session.use_strict_mode','1');
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
$csrf=$_SESSION['csrf'];
$error='';
$escape=fn(mixed $v)=>htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
try {
    $db=mcp_db();
    if ($_SERVER['REQUEST_METHOD']==='POST') {
        if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf,$_POST['csrf'])) { http_response_code(403); exit('Permintaan tidak valid. Muat ulang halaman.'); }
        $id=filter_var($_POST['draft'] ?? '',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        $action=$_POST['action'] ?? '';
        if (!$id || !in_array($action,['approve','reject'],true)) { http_response_code(400); exit('Tindakan tidak valid.'); }
        $db->beginTransaction();
        $load=$db->prepare('SELECT id,project_id,base_version,proposal,status FROM mcp_drafts WHERE id=? FOR UPDATE'); $load->execute([$id]); $draft=$load->fetch(PDO::FETCH_ASSOC);
        if (!$draft || $draft['status']!=='pending') throw new DomainException('Draft sudah diproses atau tidak ditemukan.');
        if ($action==='approve') {
            $load=$db->prepare('SELECT version,snapshot FROM projects WHERE id=? FOR UPDATE'); $load->execute([$draft['project_id']]); $project=$load->fetch(PDO::FETCH_ASSOC);
            if (!$project || (int)$project['version']!==(int)$draft['base_version']) throw new DomainException('Peta sudah berubah. Tolak draft ini dan minta agent membaca ulang proyek.');
            $next=mcp_apply_proposal(json_decode($project['snapshot'],true,48,JSON_THROW_ON_ERROR),json_decode($draft['proposal'],true,32,JSON_THROW_ON_ERROR));
            $db->prepare('UPDATE projects SET version=version+1,snapshot=? WHERE id=?')->execute([mcp_json($next),$draft['project_id']]);
        }
        $status=$action==='approve'?'applied':'rejected';
        $db->prepare('UPDATE mcp_drafts SET status=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?')->execute([$status,$id]);
        $db->commit();
        $_SESSION['flash']=$action==='approve'?'Usulan sudah ditambahkan ke peta.':'Usulan ditolak. Peta tidak berubah.';
        header('Location: /mcp/review#draft-'.$id,true,303); exit;
    }
} catch (DomainException $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    $error=$e->getMessage(); http_response_code(409);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('Peta MCP review: '.$e::class); http_response_code(500); exit('Antrean usulan sedang tidak tersedia.');
}
$flash=$_SESSION['flash'] ?? ''; unset($_SESSION['flash']); session_write_close();
$drafts=$db->query("SELECT d.*,p.name,p.version FROM mcp_drafts d JOIN projects p ON p.id=d.project_id ORDER BY d.status='pending' DESC,d.id DESC LIMIT 50")->fetchAll(PDO::FETCH_ASSOC);
?>
<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Usulan agent · Peta Testing</title>
<style>
:root{color-scheme:light;font:16px system-ui,sans-serif;background:#f5f6f9;color:#18223a}body{margin:0}main{max-width:52rem;margin:auto;padding:1.25rem}header{margin-bottom:1.5rem}a{color:#343ab1}article{background:white;border:1px solid #d8deeb;border-radius:12px;padding:1rem;margin:1rem 0;overflow-wrap:anywhere}h1{font-size:1.65rem}h2{font-size:1.15rem;margin:.35rem 0}h3{font-size:.95rem}small,p{line-height:1.5}small{color:#475570}ul{padding-left:1.35rem}li{margin:.4rem 0}button{border:1px solid #bdc4d9;border-radius:8px;background:white;color:#202941;padding:.65rem 1rem;min-height:44px;font:inherit;cursor:pointer}button[value=approve]{background:#343ab1;color:white;border-color:#343ab1}button:focus-visible,a:focus-visible{outline:2px solid #343ab1;outline-offset:3px}form{display:flex;gap:.6rem;flex-wrap:wrap}.notice{background:#fff;border:1px solid #bac2db;border-radius:8px;padding:.75rem}.error{color:#8e1725}
</style></head><body><main><header><a href="/">← Kembali ke peta</a><h1>Usulan agent</h1><p>Periksa bukti sebelum menambahkan fitur atau relasi. Usulan belum menghitung hasil tes.</p></header>
<?php if ($error): ?><p role="alert" class="notice error"><?=$escape($error)?></p><?php endif; ?>
<?php if ($flash): ?><p role="status" class="notice"><?=$escape($flash)?></p><?php endif; ?>
<?php if (!$drafts): ?><p>Belum ada usulan. Draft screening dari agent akan muncul di sini.</p><?php endif; ?>
<?php foreach ($drafts as $row): $d=json_decode($row['proposal'],true,32,JSON_THROW_ON_ERROR); $stale=(int)$row['version']!==(int)$row['base_version']; ?>
<article id="draft-<?=$escape($row['id'])?>"><small><?=$escape($row['name'])?> · #<?=$escape($row['id'])?> · <?=$escape(match($row['status']){'applied'=>'Disetujui','rejected'=>'Ditolak',default=>'Menunggu tinjauan'})?></small><h2><?=$escape($d['summary'])?></h2>
<?php if ($d['pages']): ?><h3>Halaman</h3><ul><?php foreach ($d['pages'] as $p): ?><li><strong><?=$escape($p['name'])?></strong> (<?=$escape($p['ref'])?>) · <?=$escape($p['route'])?><br><small>Bukti: <?=$escape($p['evidence'])?></small></li><?php endforeach; ?></ul><?php endif; ?>
<?php if ($d['features']): ?><h3>Fitur</h3><ul><?php foreach ($d['features'] as $f): ?><li><strong><?=$escape($f['name'])?></strong> (<?=$escape($f['ref'])?>) · halaman <?=$escape($f['page'])?><br><small>Bukti: <?=$escape($f['evidence'])?></small></li><?php endforeach; ?></ul><?php endif; ?>
<?php if ($d['dependencies']): ?><h3>Relasi</h3><ul><?php foreach ($d['dependencies'] as $r): ?><li><strong><?=$escape($r['source'])?> → <?=$escape($r['target'])?></strong> · <?=$escape($r['type'])?><br><?=$escape($r['expected'])?><br><?php if ($r['trigger']): ?><small>Pemicu: <?=$escape($r['trigger'])?></small><br><?php endif; ?><?php if ($r['condition']): ?><small>Kondisi: <?=$escape($r['condition'])?></small><br><?php endif; ?><small>Bukti: <?=$escape($r['evidence'])?></small></li><?php endforeach; ?></ul><?php endif; ?>
<?php if ($row['status']==='pending'): ?>
<?php if ($stale): ?><p class="error">Peta sudah berubah. Minta agent membuat draft baru.</p><?php endif; ?>
<form method="post" action="/mcp/review"><input type="hidden" name="csrf" value="<?=$escape($csrf)?>"><input type="hidden" name="draft" value="<?=$escape($row['id'])?>"><?php if (!$stale): ?><button name="action" value="approve">Setujui dan tambahkan</button><?php endif; ?><button name="action" value="reject">Tolak usulan</button></form>
<?php endif; ?></article><?php endforeach; ?>
</main></body></html>
