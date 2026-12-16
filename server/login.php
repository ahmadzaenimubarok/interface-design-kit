<?php
declare(strict_types=1);
require __DIR__ . '/owner-session.php';

header('Cache-Control: no-store');
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET','POST'], true)) { header('Allow: GET, POST'); http_response_code(405); exit; }
if (!peta_session_open()) { http_response_code(503); exit('Login sedang tidak tersedia. Coba lagi nanti.'); }
$destinations = ['review'=>'/mcp/review','password'=>'/account/password','impact'=>'/?mode=impact','regression'=>'/?mode=regression'];
$nextValue = $method === 'POST' ? ($_POST['next'] ?? '') : ($_GET['next'] ?? '');
$next = is_string($nextValue) && isset($destinations[$nextValue]) ? $nextValue : '';
$destination = $destinations[$next] ?? '/';
$reviewArgs=[];
if ($next==='review') {
    $params=$method==='POST' ? $_POST : $_GET;
    $projectId=filter_var($params['project_id'] ?? '',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
    $draftId=filter_var($params['draft'] ?? '',FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
    if ($projectId) {
        $reviewArgs['project_id']=$projectId;
        if ($draftId) $reviewArgs['draft']=$draftId;
        $destination.='?'.http_build_query($reviewArgs);
        if ($draftId) $destination.='#draft-'.$draftId;
    }
}
$hash = peta_owner_hash();
if (peta_claim_valid($_SESSION, $hash, time())) { session_write_close(); header('Location: '.$destination,true,303); exit; }
$_SESSION['login_csrf'] ??= bin2hex(random_bytes(32));
$csrf = $_SESSION['login_csrf'];
$error = $hash === null ? 'Login sedang tidak tersedia. Coba lagi nanti.' : '';
$username = '';
if ($method === 'POST' && $hash !== null) {
    $submittedUser = $_POST['username'] ?? null;
    $username = is_string($submittedUser) && strlen($submittedUser)<=64 && mb_check_encoding($submittedUser,'UTF-8') ? trim($submittedUser) : '';
    $password = $_POST['password'] ?? null;
    if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf,$_POST['csrf'])) {
        http_response_code(403);
        $error = 'Form sudah kedaluwarsa. Coba masuk lagi.';
    } elseif ($username === '' || !is_string($password) || $password === '') {
        http_response_code(422);
        $error = 'Isi username dan password untuk masuk.';
    } elseif (!peta_verify_login($username,$password,$hash)) {
        http_response_code(422);
        $error = 'Username atau password tidak cocok.';
    } elseif (session_regenerate_id(true)) {
        $_SESSION = peta_new_claim($hash,time());
        session_write_close();
        header('Location: '.$destination,true,303); exit;
    } else {
        http_response_code(503);
        $error = 'Sesi login belum bisa dibuat. Coba lagi nanti.';
    }
} elseif ($hash === null) { http_response_code(503); }
session_write_close();
$escape = fn(string $value) => htmlspecialchars($value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
?>
<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Masuk · Peta Testing</title>
<meta name="robots" content="noindex, nofollow">
<style>
:root{color-scheme:light;--ink:oklch(.21 .035 285);--muted:oklch(.48 .03 285);--primary:oklch(.5 .22 292);--line:oklch(.87 .022 290);--bg:oklch(.985 .004 290);font:16px ui-sans-serif,system-ui,sans-serif;color:var(--ink);background:var(--bg)}*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background-image:radial-gradient(oklch(.79 .043 291 / .68) .75px,transparent .75px);background-size:20px 20px}main{width:min(100%,26rem);background:white;border:1px solid var(--line);border-radius:16px;padding:clamp(1.25rem,5vw,2.25rem);box-shadow:0 2px 4px oklch(.3 .05 285 / .05),0 16px 44px -26px oklch(.3 .1 285 / .32)}header{display:flex;align-items:center;gap:.65rem;font-size:.92rem;font-weight:750;margin-bottom:1.55rem}header svg{width:34px;height:34px;flex:none}h1{margin:0;font-size:1.85rem;line-height:1.18;letter-spacing:-.035em}p{line-height:1.55}.intro{margin:.55rem 0 1.25rem;font-size:.95rem;color:var(--muted)}form{display:grid;gap:1rem}.field{display:grid;gap:.35rem;font-size:.875rem;font-weight:650}input{width:100%;min-height:46px;border:1px solid var(--line);border-radius:8px;padding:.65rem .75rem;color:var(--ink);background:white;font:inherit;font-size:1rem;font-weight:450}button{min-height:46px;border:0;border-radius:8px;background:var(--primary);color:white;padding:.65rem 1rem;font:inherit;font-weight:700;cursor:pointer;margin-top:.15rem}button:hover{background:oklch(.44 .2 292)}button:disabled{opacity:.55;cursor:not-allowed}input:focus-visible,button:focus-visible{outline:2px solid var(--primary);outline-offset:2px}.notice{margin:0;padding:.65rem .8rem;border:1px solid oklch(.85 .05 20);border-radius:8px;background:oklch(.98 .015 20);color:oklch(.40 .14 22);font-size:.875rem}::selection{background:oklch(.9 .06 292);color:var(--ink)}
</style>
</head>
<body><main>
<header><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--primary)"/><path d="M11 11 C17 11 15 21 21 21" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="11" r="3.2" fill="white"/><circle cx="22" cy="21" r="3.2" fill="#f4ce77"/></svg><span>Peta Testing</span></header>
<h1>Masuk</h1>
<p class="intro">Buka peta fitur, catatan pengujian, dan usulan agent.</p>
<form method="post" action="/login" novalidate>
<input type="hidden" name="csrf" value="<?=$escape($csrf)?>">
<input type="hidden" name="next" value="<?=$escape($next)?>">
<?php foreach ($reviewArgs as $field=>$value): ?><input type="hidden" name="<?=$escape($field)?>" value="<?=$escape($value)?>"><?php endforeach; ?>
<label class="field" for="owner-username">Username<input id="owner-username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="64" value="<?=$escape($username)?>"></label>
<label class="field" for="owner-password">Password<input id="owner-password" type="password" name="password" autocomplete="current-password" required maxlength="1024"></label>
<?php if ($error !== ''): ?><p class="notice" role="alert"><?=$escape($error)?></p><?php endif; ?>
<button type="submit" <?=$hash===null?'disabled':''?>>Masuk</button>
</form>
</main></body></html>
