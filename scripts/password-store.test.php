<?php
declare(strict_types=1);
require __DIR__ . '/../server/password-store.php';

function ensure(bool $ok, string $label): void { if (!$ok) throw new RuntimeException($label); }
function rejected(callable $fn, string $why): void {
    try { $fn(); } catch (DomainException $e) { ensure($e->getMessage()===$why,'Wrong rejection'); return; }
    throw new RuntimeException('Password change unexpectedly succeeded');
}
$dir = rtrim(sys_get_temp_dir(), '/').'/peta-password-test-'.bin2hex(random_bytes(8));
mkdir($dir, 0700);
$file=$dir.'/owner.htpasswd';
$old='old-test-password-123'; $new='new-test-password-456';
$oldHash=crypt($old,'$6$testsalt$');
file_put_contents($file,'ahmad:'.$oldHash."\n");
chmod($file,0640);
$original=file_get_contents($file);
try {
    rejected(fn()=>peta_change_password($file,'wrong-old-password',$new,$new),'Password saat ini tidak cocok.');
    rejected(fn()=>peta_change_password($file,$old,$new,'wrong-confirmation'),'Konfirmasi password baru tidak cocok.');
    rejected(fn()=>peta_change_password($file,$old,'short','short'),'Password baru harus minimal 12 karakter dan maksimal 72 byte.');
    rejected(fn()=>peta_change_password($file,$old,$old,$old),'Password baru harus berbeda dari password saat ini.');
    ensure(file_get_contents($file)===$original,'Failure changed the original hash');
    peta_change_password($file,$old,$new,$new);
    $entry=trim(file_get_contents($file));
    ensure(str_starts_with($entry,'ahmad:$2y$'),'New credential must use bcrypt');
    $hash=substr($entry,6);
    ensure(password_verify($new,$hash) && !password_verify($old,$hash),'New credential did not replace old');
    ensure(crypt($new,$hash)===$hash,'Host crypt is incompatible with the new hash');
    clearstatcache(true,$file);
    ensure((fileperms($file)&0777)===0640,'Credential file permissions changed');
    rejected(fn()=>peta_change_password($file,$old,'third-test-password-789','third-test-password-789'),'Password saat ini tidak cocok.');
    echo "Password rotation fixture: current-password check, validation, atomic replacement, mode, and crypt compatibility passed.\n";
} finally { foreach (glob($dir.'/*') as $path) unlink($path); rmdir($dir); }
