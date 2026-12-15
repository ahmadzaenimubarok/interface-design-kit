<?php
declare(strict_types=1);
require __DIR__ . '/../server/owner-session.php';

function check(bool $condition,string $message): void { if (!$condition) throw new RuntimeException($message); }
$t = 2000000;
$old = password_hash('qa-original-password', PASSWORD_BCRYPT);
$new = password_hash('qa-replacement-password', PASSWORD_BCRYPT);
check(peta_verify_login('ahmad','qa-original-password',$old), 'Owner login failed');
check(!peta_verify_login('someone','qa-original-password',$old), 'Non-owner login accepted');
check(!peta_verify_login('ahmad','qa-wrong-password',$old), 'Wrong password accepted');
$session = peta_new_claim($old,$t);
check(peta_claim_valid($session,$old,$t+1), 'Valid session rejected');
check(!peta_claim_valid([], $old, $t), 'Anonymous session accepted');
check(!peta_claim_valid($session,$new,$t+1), 'Password change did not revoke session');
check(!peta_claim_valid($session,$old,$t+8*3600), 'Expired session accepted');
check(!peta_claim_valid($session,$old,$t-1), 'Future timestamp accepted');
echo "Owner login and session validation passed (password, expiry, and rotation).\n";
