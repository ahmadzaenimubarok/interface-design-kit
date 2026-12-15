<?php
declare(strict_types=1);
require __DIR__ . '/owner-session.php';

header('Cache-Control: no-store');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); http_response_code(405); exit; }
if (!peta_session_open() || !peta_claim_valid($_SESSION,peta_owner_hash(),time())) { header('Location: /login',true,303); exit; }
$provided=$_POST['csrf'] ?? null;
$expected=$_SESSION['password_csrf'] ?? null;
if (!is_string($provided) || !is_string($expected) || !hash_equals($expected,$provided)) { http_response_code(403); exit('Permintaan tidak valid.'); }
peta_session_destroy();
header('Location: /login',true,303);
